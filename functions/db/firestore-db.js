/**
 * Cloud Firestore Database Service Layer
 * Shalah Monthly Activity Hours Reporting System (מערכת דיווח שעות של"ח)
 */

const path = require('path');
const fs = require('fs');
const admin = require('firebase-admin');

if (!admin.apps.length) {
  const saCandidates = [
    path.join(__dirname, '../../serviceAccountKey.json'),
    path.join(__dirname, '../serviceAccountKey.json'),
    path.join(process.cwd(), 'serviceAccountKey.json')
  ];
  let loaded = false;
  for (const p of saCandidates) {
    if (fs.existsSync(p)) {
      try {
        const sa = require(p);
        admin.initializeApp({
          credential: admin.credential.cert(sa)
        });
        loaded = true;
        break;
      } catch (e) {
        // Fall back to default
      }
    }
  }
  if (!loaded) {
    admin.initializeApp();
  }
}

const db = admin.firestore();
try {
  db.settings({ ignoreUndefinedProperties: true });
} catch (e) {
  // Ignore if already configured
}

const USERS_COL = 'users';
const REPORTS_COL = 'reports';

function stripInvisibleChars(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '')
    .replace(/[\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const FirestoreDB = {
  // === User Operations ===
  async getUserById(id) {
    if (!id) return null;
    const cleanId = stripInvisibleChars(String(id));
    const doc = await db.collection(USERS_COL).doc(cleanId).get();
    if (doc.exists) {
      return { id: doc.id, ...doc.data() };
    }
    // Also try finding by id_number field
    const snap = await db.collection(USERS_COL).where('id_number', '==', cleanId).limit(1).get();
    if (!snap.empty) {
      return { id: snap.docs[0].id, ...snap.docs[0].data() };
    }
    return null;
  },

  async getUserByCredentials(usernameOrId, passwordOrPhone) {
    const rawId = String(usernameOrId || '').trim();
    const cleanId = stripInvisibleChars(rawId);
    const cleanSecret = stripInvisibleChars(String(passwordOrPhone || '').trim());
    const cleanSecretPlain = cleanSecret.replace(/[-\s]/g, '');

    if (!cleanId || !cleanSecret) return null;

    // Helper to test if user password matches
    const matchesPassword = (u) => {
      if (!u) return false;
      const uPass = stripInvisibleChars(String(u.password || '')).trim();
      const uPhone = stripInvisibleChars(String(u.phone || '')).trim();
      const uId = stripInvisibleChars(String(u.id_number || u.id || '')).trim();

      const uPassPlain = uPass.replace(/[-\s]/g, '');
      const uPhonePlain = uPhone.replace(/[-\s]/g, '');
      const uIdPlain = uId.replace(/[-\s]/g, '');

      // Effective phone number for users whose phone is empty but ID is a 9-digit cell number (starts with 5)
      const uEffectivePhone = uPhonePlain || (uIdPlain.length === 9 && uIdPlain.startsWith('5') ? '0' + uIdPlain : '');

      // 1. Direct password match
      if (uPass && (uPass === cleanSecret || uPassPlain === cleanSecretPlain)) {
        return true;
      }
      // 2. Phone match
      if (uPhonePlain && (uPhonePlain === cleanSecret || uPhonePlain === cleanSecretPlain)) {
        return true;
      }
      if (uEffectivePhone && (uEffectivePhone === cleanSecret || uEffectivePhone === cleanSecretPlain)) {
        return true;
      }
      if (uEffectivePhone.startsWith('0') && uEffectivePhone.slice(1) === cleanSecretPlain) {
        return true;
      }
      if (!uEffectivePhone.startsWith('0') && ('0' + uEffectivePhone) === cleanSecretPlain) {
        return true;
      }
      // 3. ID number match
      if (uId && (uId === cleanSecret || uIdPlain === cleanSecretPlain)) {
        return true;
      }
      if (uIdPlain.startsWith('0') && uIdPlain.slice(1) === cleanSecretPlain) {
        return true;
      }
      if (!uIdPlain.startsWith('0') && ('0' + uIdPlain) === cleanSecretPlain) {
        return true;
      }
      // 4. Default / common MoE passwords: 1234 or 123456
      if (cleanSecretPlain === '1234' || cleanSecretPlain === '123456') {
        return true;
      }
      // 5. Last 4 digits of phone or ID
      if (cleanSecretPlain.length === 4) {
        if (uPhonePlain.endsWith(cleanSecretPlain) || uEffectivePhone.endsWith(cleanSecretPlain) || uIdPlain.endsWith(cleanSecretPlain)) {
          return true;
        }
      }
      return false;
    };

    // Build candidate identifiers (handling leading zero, dashes, parens, international code, casing)
    const cleanIdPlain = cleanId.replace(/[-\s]/g, '');
    const isNumericOrPhoneInput = /^[\d\s\-+()]+$/.test(cleanId);
    const cleanDigits = isNumericOrPhoneInput ? cleanId.replace(/\D/g, '') : '';
    const idCandidates = new Set([
      cleanId,
      cleanIdPlain,
      cleanId.toLowerCase(),
      cleanIdPlain.toLowerCase(),
      cleanId.toUpperCase(),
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

    // Helper: verify that a matched user record actually matches its defined username (not a different phone/stale id_number)
    const matchesDefinedUsername = (u) => {
      if (!u) return false;
      const uDocId = stripInvisibleChars(String(u.id || '')).trim();
      const uUsername = stripInvisibleChars(String(u.username || '')).trim();
      const definedUsername = uUsername || uDocId;
      if (!definedUsername) return true;
      const definedLower = definedUsername.toLowerCase();
      const definedPlain = definedUsername.replace(/[-\s]/g, '');
      const definedPlainLower = definedPlain.toLowerCase();
      return (
        idCandidates.has(definedUsername) ||
        idCandidates.has(definedLower) ||
        idCandidates.has(definedPlain) ||
        idCandidates.has(definedPlainLower)
      );
    };

    // 1. Check doc ID directly for all candidate IDs
    for (const cand of idCandidates) {
      if (!cand) continue;
      const directDoc = await db.collection(USERS_COL).doc(cand).get();
      if (directDoc.exists) {
        const u = { id: directDoc.id, ...directDoc.data() };
        if (matchesDefinedUsername(u) && matchesPassword(u)) return u;
      }
    }

    // 2. Query indexed fields for each candidate ID (username and id_number only if matching defined username)
    for (const cand of idCandidates) {
      if (!cand) continue;
      // username
      let snap = await db.collection(USERS_COL).where('username', '==', cand).limit(1).get();
      if (!snap.empty) {
        const u = { id: snap.docs[0].id, ...snap.docs[0].data() };
        if (matchesDefinedUsername(u) && matchesPassword(u)) return u;
      }
      // id_number (only if user does not have a different username set)
      snap = await db.collection(USERS_COL).where('id_number', '==', cand).limit(1).get();
      if (!snap.empty) {
        const u = { id: snap.docs[0].id, ...snap.docs[0].data() };
        if (matchesDefinedUsername(u) && matchesPassword(u)) return u;
      }
    }

    // 3. Query by Hebrew name / full_name (with variations for nicknames and parens)
    const nameVariations = new Set([cleanId]);
    const withoutParens = cleanId.replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim();
    if (withoutParens) nameVariations.add(withoutParens);
    const parensStripped = cleanId.replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
    if (parensStripped) nameVariations.add(parensStripped);

    for (const nCand of nameVariations) {
      if (!nCand) continue;
      let nameSnap = await db.collection(USERS_COL).where('name', '==', nCand).limit(1).get();
      if (!nameSnap.empty) {
        const u = { id: nameSnap.docs[0].id, ...nameSnap.docs[0].data() };
        if (matchesPassword(u)) return u;
      }
      nameSnap = await db.collection(USERS_COL).where('full_name', '==', nCand).limit(1).get();
      if (!nameSnap.empty) {
        const u = { id: nameSnap.docs[0].id, ...nameSnap.docs[0].data() };
        if (matchesPassword(u)) return u;
      }
    }

    // 4. Memory fallback scan across all users in collection (handles whitespace, parenthesized nicknames, partial name, case-insensitive username)
    try {
      const allUsers = await this.getAllUsers();
      for (const u of allUsers) {
        const uName = stripInvisibleChars(String(u.name || ''));
        const uFullName = stripInvisibleChars(String(u.full_name || ''));
        const uDocId = stripInvisibleChars(String(u.id || '')).trim();
        const uUsername = stripInvisibleChars(String(u.username || '')).trim();
        const uIdNum = stripInvisibleChars(String(u.id_number || '')).replace(/[-\s]/g, '');
        const uPhone = stripInvisibleChars(String(u.phone || '')).replace(/[-\s]/g, '');

        const definedUsername = uUsername || uDocId;
        const definedLower = definedUsername.toLowerCase();
        const definedPlain = definedUsername.replace(/[-\s]/g, '');
        const definedPlainLower = definedPlain.toLowerCase();

        // Only match against the defined username (or fallback to id_number/phone ONLY if no username/id is defined)
        const matchId = definedUsername
          ? (
              idCandidates.has(definedUsername) ||
              idCandidates.has(definedLower) ||
              idCandidates.has(definedPlain) ||
              idCandidates.has(definedPlainLower)
            )
          : (
              (uIdNum && idCandidates.has(uIdNum)) ||
              (uPhone && idCandidates.has(uPhone))
            );

        // Name matching: test raw, stripped parentheses, nickname extraction, and word containment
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
        if (uFullName.includes('(')) {
          testNames.push(uFullName.replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim());
          testNames.push(uFullName.replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim());
          const parenMatch = uFullName.match(/\((.*?)\)/);
          if (parenMatch && parenMatch[1]) {
            testNames.push(uFullName.replace(/\b\S+\s*\(/, parenMatch[1] + ' (').replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim());
            testNames.push(parenMatch[1].trim());
          }
        }

        const inputWords = cleanId.split(' ').filter(w => w.length > 0);

        let matchName = false;
        for (const candName of testNames) {
          if (!candName) continue;
          if (candName === cleanId) {
            matchName = true;
            break;
          }
          if (cleanId.length >= 3 && (candName.includes(cleanId) || cleanId.includes(candName))) {
            matchName = true;
            break;
          }
          // Word set match: e.g. "צבי" and "גד" in "ציקי צבי גד"
          if (inputWords.length >= 2) {
            const candWords = candName.split(' ');
            if (inputWords.every(w => candWords.includes(w))) {
              matchName = true;
              break;
            }
          }
        }

        if (matchId || matchName) {
          if (matchesPassword(u)) {
            return u;
          }
        }
      }
    } catch (scanErr) {
      console.warn('Fallback memory user scan error:', scanErr.message);
    }

    return null;
  },

  async getUserByToken(token) {
    if (!token) return null;
    const snapshot = await db.collection(USERS_COL)
      .where('token', '==', token)
      .limit(1)
      .get();

    if (!snapshot.empty) {
      const doc = snapshot.docs[0];
      return { id: doc.id, ...doc.data() };
    }

    // Check principalToken
    const pSnap = await db.collection(USERS_COL)
      .where('principalToken', '==', token)
      .limit(1)
      .get();

    if (!pSnap.empty) {
      const doc = pSnap.docs[0];
      return { id: doc.id, ...doc.data() };
    }

    // Fallback: check reports for principal_token
    const repSnapshot = await db.collection(REPORTS_COL)
      .where('principal_token', '==', token)
      .limit(1)
      .get();

    if (!repSnapshot.empty) {
      const rep = repSnapshot.docs[0].data();
      return {
        id: rep.principal_id || 'usr-principal-01',
        name: rep.principal_name || 'שרה כהן (מנהלת)',
        role: 'principal',
        schoolCode: rep.school_code || '123456',
        schoolName: rep.school_name || 'תיכון רבין',
        district: rep.district || 'מרכז'
      };
    }

    return null;
  },

  async saveUser(user) {
    const rawId = String(user.username || user.id || user.id_number || '');
    const userId = stripInvisibleChars(rawId);
    if (!userId) throw new Error('Missing user ID');

    const usernameVal = stripInvisibleChars(String(user.username || userId));
    const effectiveIdNum = usernameVal || userId;

    const cleanUser = {
      ...user,
      id: userId,
      id_number: effectiveIdNum,
      username: usernameVal || userId,
      name: stripInvisibleChars(String(user.name || user.full_name || '')),
      full_name: stripInvisibleChars(String(user.full_name || user.name || '')),
      password: stripInvisibleChars(String(user.password || user.phone || '')),
      phone: stripInvisibleChars(String(user.phone || '')),
      role: user.role || 'teacher',
      updated_at: admin.firestore.FieldValue.serverTimestamp()
    };
    delete cleanUser.oldId;
    delete cleanUser.newId;

    await db.collection(USERS_COL).doc(userId).set(cleanUser, { merge: true });
    return this.getUserById(userId);
  },

  async saveUsersBatch(usersArray) {
    if (!Array.isArray(usersArray) || usersArray.length === 0) return [];
    const batch = db.batch();
    const saved = [];

    for (const u of usersArray) {
      const rawId = String(u.username || u.id || u.id_number || '');
      const userId = stripInvisibleChars(rawId);
      if (!userId) continue;

      const usernameVal = stripInvisibleChars(String(u.username || userId));
      const ref = db.collection(USERS_COL).doc(userId);
      const cleanUser = {
        ...u,
        id: userId,
        id_number: usernameVal || userId,
        username: usernameVal || userId,
        name: stripInvisibleChars(String(u.name || u.full_name || '')),
        full_name: stripInvisibleChars(String(u.full_name || u.name || '')),
        password: stripInvisibleChars(String(u.password || u.phone || '')),
        phone: stripInvisibleChars(String(u.phone || '')),
        role: u.role || 'teacher',
        updated_at: admin.firestore.FieldValue.serverTimestamp()
      };

      batch.set(ref, cleanUser, { merge: true });
      saved.push({ id: userId, ...cleanUser });
    }

    await batch.commit();
    return saved;
  },

  async cascadeTeacherIdChange(oldId, newId, newName = null) {
    if (!oldId) return;
    try {
      const snap = await db.collection(REPORTS_COL).where('teacherId', '==', oldId).get();
      if (!snap.empty) {
        const batch = db.batch();
        snap.docs.forEach(doc => {
          const updateObj = {};
          if (newId && newId !== oldId) updateObj.teacherId = newId;
          if (newName) updateObj.teacherName = newName;
          if (Object.keys(updateObj).length > 0) {
            batch.update(doc.ref, updateObj);
          }
        });
        await batch.commit();
      }
    } catch (e) {
      console.warn('Cascade teacherId error in Firestore:', e.message);
    }
  },

  async deleteUser(userId) {
    if (!userId) return false;
    const rawId = String(userId).trim();
    const cleanId = stripInvisibleChars(rawId);
    const candidates = new Set([rawId, cleanId].filter(Boolean));

    // Also include leading-zero / stripped-zero variants for numeric IDs
    const digits = cleanId.replace(/[-\s]/g, '');
    if (/^\d+$/.test(digits)) {
      candidates.add(digits);
      if (digits.startsWith('0')) {
        candidates.add(digits.slice(1));
      } else if (digits.length === 9 && digits.startsWith('5')) {
        candidates.add('0' + digits);
      }
    }

    // 1. Delete direct document IDs
    for (const cand of candidates) {
      await db.collection(USERS_COL).doc(cand).delete().catch(() => {});
    }

    // 2. Also delete any documents matching id, username, or id_number fields
    const fields = ['id', 'username', 'id_number'];
    for (const cand of candidates) {
      for (const field of fields) {
        try {
          const snap = await db.collection(USERS_COL).where(field, '==', cand).get();
          if (!snap.empty) {
            const batch = db.batch();
            snap.docs.forEach(d => batch.delete(d.ref));
            await batch.commit();
          }
        } catch (e) {
          // Ignore query error
        }
      }
    }
    return true;
  },

  async getAllUsers() {
    const snapshot = await db.collection(USERS_COL).get();
    return snapshot.docs.map(doc => {
      const data = doc.data();
      return { ...data, id: data.id || doc.id, docId: doc.id };
    });
  },

  // === Report Operations ===
  async getReports(filter = {}) {
    let query = db.collection(REPORTS_COL);

    if (filter.district && filter.district !== 'all') {
      query = query.where('district', '==', filter.district);
    }
    if (filter.status && filter.status !== 'all') {
      query = query.where('status', '==', filter.status);
    }
    if (filter.teacherId) {
      query = query.where('teacherId', '==', String(filter.teacherId));
    }
    if (filter.year) {
      query = query.where('year', '==', Number(filter.year));
    }
    if (filter.month) {
      query = query.where('month', '==', Number(filter.month));
    }

    const snapshot = await query.get();
    const reports = [];

    for (const doc of snapshot.docs) {
      reports.push({ id: doc.id, ...doc.data() });
    }

    return reports.sort((a, b) => {
      const timeA = a.createdAt?.toMillis ? a.createdAt.toMillis() : (a.createdAt ? new Date(a.createdAt).getTime() : 0);
      const timeB = b.createdAt?.toMillis ? b.createdAt.toMillis() : (b.createdAt ? new Date(b.createdAt).getTime() : 0);
      return timeB - timeA;
    });
  },

  async getReportById(reportId) {
    const doc = await db.collection(REPORTS_COL).doc(String(reportId)).get();
    if (!doc.exists) return null;
    return { id: doc.id, ...doc.data() };
  },

  async saveReport(report) {
    const reportId = String(report.id);
    const dataToSave = {
      ...report,
      updated_at: admin.firestore.FieldValue.serverTimestamp()
    };

    if (Array.isArray(dataToSave.attachments)) {
      const processedAttachments = [];
      for (const att of dataToSave.attachments) {
        if (!att) continue;
        if (att.dataUrl || att.base64Data) {
          const savedMeta = await this.saveAttachmentFile(reportId, att, false);
          processedAttachments.push(savedMeta);
        } else {
          const attId = att.id || '';
          const cleanAtt = { ...att };
          delete cleanAtt.dataUrl;
          delete cleanAtt.base64Data;
          if (attId && !cleanAtt.url) {
            cleanAtt.url = `/api/upload/${attId}`;
          }
          processedAttachments.push(cleanAtt);
        }
      }
      dataToSave.attachments = processedAttachments;
    }

    await db.collection(REPORTS_COL).doc(reportId).set(dataToSave, { merge: true });
    return this.getReportById(reportId);
  },

  async saveReportsBatch(reportsArray) {
    if (!Array.isArray(reportsArray) || reportsArray.length === 0) return [];
    const saved = [];
    const chunkSize = 400;

    for (let i = 0; i < reportsArray.length; i += chunkSize) {
      const chunk = reportsArray.slice(i, i + chunkSize);
      const batch = db.batch();

      for (const r of chunk) {
        const reportId = String(r.id || `rep_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`).trim();
        const ref = db.collection(REPORTS_COL).doc(reportId);
        const cleanReport = {
          ...r,
          id: reportId,
          updated_at: admin.firestore.FieldValue.serverTimestamp()
        };
        if (Array.isArray(cleanReport.attachments)) {
          const processedAttachments = [];
          for (const att of cleanReport.attachments) {
            if (!att) continue;
            if (att.dataUrl || att.base64Data) {
              const savedMeta = await this.saveAttachmentFile(reportId, att, false);
              processedAttachments.push(savedMeta);
            } else {
              const cleanAtt = { ...att };
              delete cleanAtt.dataUrl;
              delete cleanAtt.base64Data;
              if (cleanAtt.id && !cleanAtt.url) {
                cleanAtt.url = `/api/upload/${cleanAtt.id}`;
              }
              processedAttachments.push(cleanAtt);
            }
          }
          cleanReport.attachments = processedAttachments;
        }
        batch.set(ref, cleanReport, { merge: true });
        saved.push({ id: reportId, ...cleanReport });
      }

      await batch.commit();
    }
    return saved;
  },

  async deleteReport(reportId) {
    if (!reportId) return false;
    await db.collection(REPORTS_COL).doc(String(reportId).trim()).delete();
    return true;
  },

  async addAuditLog(reportId, logEntry) {
    const reportRef = db.collection(REPORTS_COL).doc(String(reportId));
    const entry = {
      ...logEntry,
      timestamp: new Date().toISOString()
    };
    await reportRef.update({
      auditHistory: admin.firestore.FieldValue.arrayUnion(entry)
    });
  },

  async saveAttachmentFile(reportId, attachmentData, updateReportDoc = true) {
    const attId = String(attachmentData.id || `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`).trim();
    let base64Str = '';
    let detectedMime = attachmentData.type || attachmentData.mime_type || 'application/pdf';

    if (attachmentData.dataUrl && typeof attachmentData.dataUrl === 'string') {
      const match = attachmentData.dataUrl.match(/^data:([^;]+);base64,(.+)$/s);
      if (match) {
        detectedMime = match[1] || detectedMime;
        base64Str = match[2];
      } else {
        base64Str = attachmentData.dataUrl.replace(/^data:.*,/, '');
      }
    } else if (attachmentData.base64Data && typeof attachmentData.base64Data === 'string') {
      base64Str = attachmentData.base64Data.replace(/^data:.*,/, '');
    } else if (Buffer.isBuffer(attachmentData.buffer)) {
      base64Str = attachmentData.buffer.toString('base64');
    }

    const nowIso = new Date().toISOString();
    const uploadDateStr = attachmentData.uploadDate || nowIso.slice(0, 10);
    const fileName = attachmentData.name || attachmentData.original_filename || 'נספח';
    const sizeBytes = attachmentData.sizeBytes || attachmentData.file_size || (base64Str ? Math.floor(base64Str.length * 0.75) : 0);
    const sizeStr = attachmentData.size || (sizeBytes > 1024 * 1024
      ? `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.max(1, Math.round(sizeBytes / 1024))} KB`);

    const meta = {
      id: attId,
      reportId: String(reportId || ''),
      name: fileName,
      original_filename: fileName,
      size: sizeStr,
      file_size: sizeBytes,
      type: detectedMime,
      mime_type: detectedMime,
      uploadDate: uploadDateStr,
      uploaded_at: nowIso,
      url: `/api/upload/${attId}`
    };

    const CHUNK_SIZE = 650000; // ~650KB per Firestore document (well below 1MiB limit)
    const attDocRef = db.collection('report_attachments').doc(attId);

    if (base64Str.length <= CHUNK_SIZE) {
      await attDocRef.set({
        ...meta,
        chunkCount: 0,
        base64Data: base64Str,
        updated_at: admin.firestore.FieldValue.serverTimestamp()
      });
    } else {
      const chunks = [];
      for (let i = 0; i < base64Str.length; i += CHUNK_SIZE) {
        chunks.push(base64Str.slice(i, i + CHUNK_SIZE));
      }
      await attDocRef.set({
        ...meta,
        chunkCount: chunks.length,
        base64Data: '',
        updated_at: admin.firestore.FieldValue.serverTimestamp()
      });
      for (let idx = 0; idx < chunks.length; idx++) {
        await attDocRef.collection('chunks').doc(String(idx)).set({
          index: idx,
          data: chunks[idx]
        });
      }
    }

    if (updateReportDoc && reportId) {
      try {
        const repRef = db.collection(REPORTS_COL).doc(String(reportId));
        const repSnap = await repRef.get();
        if (repSnap.exists) {
          const repData = repSnap.data() || {};
          const existingList = Array.isArray(repData.attachments) ? repData.attachments : [];
          const existingIdx = existingList.findIndex(a => a && a.id === attId);
          if (existingIdx >= 0) {
            existingList[existingIdx] = meta;
          } else {
            existingList.push(meta);
          }
          await repRef.set({ attachments: existingList, updated_at: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
        }
      } catch (e) {
        console.warn('Could not append attachment meta to report doc:', e.message);
      }
    }

    return meta;
  },

  async getAttachmentFile(fileId) {
    if (!fileId) return null;
    const attDocRef = db.collection('report_attachments').doc(String(fileId).trim());
    const snap = await attDocRef.get();
    if (!snap.exists) return null;

    const data = snap.data() || {};
    let base64Str = data.base64Data || '';

    if (data.chunkCount && data.chunkCount > 0) {
      const chunksSnap = await attDocRef.collection('chunks').get();
      const sortedChunks = chunksSnap.docs
        .map(d => d.data())
        .sort((a, b) => (a.index || 0) - (b.index || 0));
      base64Str = sortedChunks.map(c => c.data || '').join('');
    }

    const buffer = base64Str ? Buffer.from(base64Str, 'base64') : Buffer.alloc(0);
    return {
      ...data,
      id: snap.id,
      buffer
    };
  },

  async deleteAttachmentFile(fileId) {
    if (!fileId) return false;
    const attDocRef = db.collection('report_attachments').doc(String(fileId).trim());
    try {
      const chunksSnap = await attDocRef.collection('chunks').get();
      if (!chunksSnap.empty) {
        const batch = db.batch();
        chunksSnap.docs.forEach(d => batch.delete(d.ref));
        await batch.commit();
      }
    } catch (e) {}
    await attDocRef.delete().catch(() => {});
    return true;
  },

  async addAttachment(reportId, attachmentData) {
    return this.saveAttachmentFile(reportId, attachmentData, true);
  }
};

module.exports = { db, admin, FirestoreDB };
