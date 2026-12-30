/**
 * Firebase Authentication & Role-Based Authorization Middleware
 * Shalah Monthly Activity Hours Reporting System (מערכת דיווח שעות של"ח)
 */

const admin = require('firebase-admin');
const { FirestoreDB } = require('../db/firestore-db');

const SUPER_ADMIN_ROLES = new Set(['site_admin', 'superadmin']);

/**
 * Sanitize UID for Firebase Auth (max 128 chars, non-empty)
 */
function toFirebaseUid(rawId) {
  const clean = String(rawId || '').trim();
  if (!clean) return 'user_' + Date.now();
  return clean.slice(0, 128);
}

/**
 * Issue a signed Firebase Custom Token with role & scope claims.
 * The web client exchanges this customToken via firebase.auth().signInWithCustomToken()
 * to obtain a standard Firebase Auth ID Token (JWT) verified on every API call.
 */
async function createFirebaseCustomToken(user, extraClaims = {}) {
  if (!user) throw new Error('Cannot create Firebase custom token without user');
  const uid = toFirebaseUid(user.id || user.username || user.id_number);
  const claims = {
    role: String(user.role || 'teacher').trim(),
    district: String(user.district || '').trim(),
    schoolCode: String(user.schoolCode || user.school_code || '').trim(),
    userId: uid,
    ...extraClaims
  };

  return admin.auth().createCustomToken(uid, claims);
}

/**
 * Extract Bearer token from Authorization header (or optional query param for file downloads)
 */
function extractIdToken(req, allowQueryToken = false) {
  const authHeader = req.headers && (req.headers.authorization || req.headers.Authorization);
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  if (allowQueryToken && req.query && typeof req.query.authToken === 'string' && req.query.authToken.trim()) {
    return req.query.authToken.trim();
  }
  return null;
}

/**
 * Core middleware: verifies Firebase Auth ID Token on incoming requests.
 * Populates req.authUser = { uid, role, district, schoolCode, claims }.
 */
async function verifyFirebaseToken(req, res, next) {
  try {
    const allowQuery = req.method === 'GET' && req.baseUrl && req.baseUrl.includes('/upload');
    const idToken = extractIdToken(req, allowQuery);

    if (!idToken) {
      return res.status(401).json({
        success: false,
        code: 'AUTH_REQUIRED',
        error: 'נדרשת הזדהות למערכת (חסר טוקן Firebase Auth).'
      });
    }

    const decoded = await admin.auth().verifyIdToken(idToken);
    let role = decoded.role || '';
    let district = decoded.district || '';
    let schoolCode = decoded.schoolCode || '';

    // If custom claims are not present on the token, resolve role from Firestore
    if (!role && FirestoreDB && typeof FirestoreDB.getUserById === 'function') {
      try {
        const fsUser = await FirestoreDB.getUserById(decoded.uid);
        if (fsUser) {
          role = fsUser.role || 'teacher';
          district = district || fsUser.district || '';
          schoolCode = schoolCode || fsUser.schoolCode || fsUser.school_code || '';
        }
      } catch (e) {
        // Ignore lookup error and default to teacher
      }
    }

    req.authUser = {
      uid: decoded.uid,
      role: role || 'teacher',
      district,
      schoolCode,
      reportId: decoded.reportId || null,
      claims: decoded
    };

    return next();
  } catch (err) {
    console.warn('Firebase ID Token verification failed:', err.code || err.message);
    return res.status(401).json({
      success: false,
      code: 'INVALID_TOKEN',
      error: 'פג תוקף ההתחברות או שהטוקן אינו תקף. נא להתחבר מחדש.'
    });
  }
}

/**
 * Role-based authorization middleware (must run after verifyFirebaseToken)
 */
function requireRole(...allowedRoles) {
  const allowedSet = new Set(allowedRoles);
  return (req, res, next) => {
    if (!req.authUser) {
      return res.status(401).json({
        success: false,
        code: 'AUTH_REQUIRED',
        error: 'נדרשת הזדהות למערכת.'
      });
    }

    const userRole = String(req.authUser.role || '').trim();
    if (SUPER_ADMIN_ROLES.has(userRole) || allowedSet.has(userRole)) {
      return next();
    }

    return res.status(403).json({
      success: false,
      code: 'FORBIDDEN',
      error: 'אין לך הרשאה מתאימה לביצוע פעולה זו.'
    });
  };
}

/**
 * Allow access if the authenticated user is acting on their own resource
 * OR has one of the specified elevated roles.
 */
function requireSelfOrRole(paramName, ...allowedRoles) {
  const allowedSet = new Set(allowedRoles);
  return (req, res, next) => {
    if (!req.authUser) {
      return res.status(401).json({
        success: false,
        code: 'AUTH_REQUIRED',
        error: 'נדרשת הזדהות למערכת.'
      });
    }

    const userRole = String(req.authUser.role || '').trim();
    const targetId = String((req.params && req.params[paramName]) || '').trim();
    const uid = String(req.authUser.uid || '').trim();

    if (
      SUPER_ADMIN_ROLES.has(userRole) ||
      allowedSet.has(userRole) ||
      (targetId && uid && targetId === uid)
    ) {
      return next();
    }

    return res.status(403).json({
      success: false,
      code: 'FORBIDDEN',
      error: 'אין לך הרשאה לגשת או לעדכן נתונים של משתמש אחר.'
    });
  };
}

module.exports = {
  createFirebaseCustomToken,
  verifyFirebaseToken,
  requireRole,
  requireSelfOrRole,
  extractIdToken,
  SUPER_ADMIN_ROLES
};
