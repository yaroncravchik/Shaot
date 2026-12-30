const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const { db } = require('../db/database');
const { FirestoreDB } = require('../db/firestore-db');
const { HEBREW_MONTH_NAMES } = require('../services/calendarService');
const { signReport } = require('../services/cryptoService');
const { generateReportsSummaryExcel } = require('../services/excelService');

/**
 * GET /api/admin/reports
 * Master list of all reports in the system with comprehensive filters & statistics
 */
router.get('/reports', (req, res) => {
  try {
    const { district, status, supervisorId, year, month, search } = req.query;

    let sql = `
      SELECT
        r.*,
        u.full_name as teacher_name,
        u.id_number,
        u.phone as teacher_phone,
        u.email as teacher_email,
        u.school_name,
        u.school_code,
        u.district,
        u.municipality,
        u.job_percentage,
        u.principal_name,
        u.supervisor_id,
        (SELECT full_name FROM users WHERE id = u.supervisor_id) as supervisor_name,
        COALESCE((SELECT SUM(regular_hours) FROM report_days WHERE report_id = r.id), 0) as total_regular_hours,
        COALESCE((SELECT SUM(absence_hours) FROM report_days WHERE report_id = r.id), 0) as total_absence_hours,
        COALESCE((SELECT SUM(overtime_hours) FROM report_days WHERE report_id = r.id), 0) as total_overtime_hours,
        COALESCE((SELECT COUNT(*) FROM report_days WHERE report_id = r.id AND supervisor_edited = 1), 0) as supervisor_edited_count,
        COALESCE((SELECT COUNT(*) FROM report_attachments WHERE report_id = r.id), 0) as attachments_count
      FROM reports r
      JOIN users u ON r.user_id = u.id
      WHERE 1=1
    `;

    const params = [];

    if (district) {
      sql += ' AND u.district = ?';
      params.push(district);
    }
    if (status) {
      sql += ' AND r.status = ?';
      params.push(status);
    }
    if (supervisorId) {
      sql += ' AND u.supervisor_id = ?';
      params.push(supervisorId);
    }
    if (year) {
      sql += ' AND r.year = ?';
      params.push(parseInt(year, 10));
    }
    if (month) {
      sql += ' AND r.month = ?';
      params.push(parseInt(month, 10));
    }
    if (search) {
      sql += ' AND (u.full_name LIKE ? OR u.id_number LIKE ? OR u.school_name LIKE ? OR r.digital_signature_id LIKE ?)';
      const term = `%${search}%`;
      params.push(term, term, term, term);
    }

    sql += ' ORDER BY r.year DESC, r.month DESC, u.district ASC, u.full_name ASC';

    const reports = db.prepare(sql).all(params);

    // Calculate Master Statistics
    const allReports = db.prepare('SELECT status, user_id, id FROM reports').all();
    const stats = {
      total_reports: allReports.length,
      pending_admin: allReports.filter(r => r.status === 'supervisor_approved').length,
      supervisor_approved: allReports.filter(r => r.status === 'supervisor_approved').length,
      approved_for_payment: allReports.filter(r => r.status === 'approved_for_payment').length,
      drafts: allReports.filter(r => r.status === 'draft').length,
      returned: allReports.filter(r => r.status === 'returned_to_teacher' || r.status === 'returned_to_supervisor').length,
      total_teachers: db.prepare('SELECT COUNT(*) as c FROM users WHERE role = "teacher"').get().c,
      total_supervisors: db.prepare('SELECT COUNT(*) as c FROM users WHERE role = "supervisor"').get().c
    };

    // Calculate total hours payable
    const totalHoursResult = db.prepare(`
      SELECT
        COALESCE(SUM(regular_hours - absence_hours + overtime_hours), 0) as total_payable_hours
      FROM report_days rd
      JOIN reports r ON rd.report_id = r.id
      WHERE r.status = 'approved_for_payment'
    `).get();

    stats.total_paid_hours = totalHoursResult ? totalHoursResult.total_payable_hours : 0;

    return res.json({
      success: true,
      stats,
      reports: reports.map(r => ({
        ...r,
        month_name: HEBREW_MONTH_NAMES[r.month] || r.month,
        total_payable_hours: (r.total_regular_hours - r.total_absence_hours + r.total_overtime_hours)
      }))
    });
  } catch (err) {
    console.error('Admin get reports error:', err);
    return res.status(500).json({ success: false, error: 'שגיאה בשליפת דוחות מנהל מערכת.' });
  }
});

/**
 * GET /api/admin/reports/:id
 * Single report detailed view for Super Admin
 */
router.get('/reports/:id', (req, res) => {
  try {
    const { id } = req.params;

    const report = db.prepare(`
      SELECT
        r.*,
        u.full_name as teacher_name,
        u.id_number,
        u.phone as teacher_phone,
        u.email as teacher_email,
        u.school_name,
        u.school_code,
        u.district,
        u.municipality,
        u.job_percentage,
        u.principal_name,
        u.principal_email,
        u.supervisor_id,
        (SELECT full_name FROM users WHERE id = u.supervisor_id) as supervisor_name
      FROM reports r
      JOIN users u ON r.user_id = u.id
      WHERE r.id = ?
    `).get(id);

    if (!report) {
      return res.status(404).json({ success: false, error: 'דוח לא נמצא.' });
    }

    const days = db.prepare(`
      SELECT * FROM report_days
      WHERE report_id = ?
      ORDER BY day_number ASC
    `).all(id);

    const attachments = db.prepare(`
      SELECT id, original_filename, file_size, mime_type, uploaded_at
      FROM report_attachments
      WHERE report_id = ?
      ORDER BY uploaded_at ASC
    `).all(id);

    const auditLogs = db.prepare(`
      SELECT * FROM audit_logs
      WHERE report_id = ?
      ORDER BY timestamp DESC
    `).all(id);

    let totalRegular = 0;
    let totalAbsence = 0;
    let totalOvertime = 0;
    let supervisorEditsCount = 0;

    days.forEach(d => {
      totalRegular += d.regular_hours;
      totalAbsence += d.absence_hours;
      totalOvertime += d.overtime_hours;
      if (d.supervisor_edited) supervisorEditsCount++;
    });

    const summary = {
      total_regular_hours: totalRegular,
      total_absence_hours: totalAbsence,
      total_overtime_hours: totalOvertime,
      total_payable_hours: totalRegular - totalAbsence + totalOvertime,
      supervisor_edits_count: supervisorEditsCount
    };

    return res.json({
      success: true,
      report: {
        ...report,
        month_name: HEBREW_MONTH_NAMES[report.month] || report.month
      },
      summary,
      days,
      attachments,
      auditLogs
    });
  } catch (err) {
    console.error('Admin get single report error:', err);
    return res.status(500).json({ success: false, error: 'שגיאה בשליפת נתוני הדוח.' });
  }
});

/**
 * POST /api/admin/reports/bulk-approve-payment
 * Bulk final approval for payment - triggers RSA 2048-bit digital signing for each eligible report
 */
router.post('/reports/bulk-approve-payment', (req, res) => {
  try {
    const { report_ids, admin_user_id, admin_name, admin_notes } = req.body || {};

    if (!Array.isArray(report_ids) || report_ids.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'יש לבחור לפחות דוח אחד לאישור.'
      });
    }

    const uniqueIds = Array.from(new Set(report_ids.map(id => String(id || '').trim()).filter(Boolean)));
    const approved = [];
    const skipped = [];
    const now = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const signerName = admin_name || 'רונן - ממונה מחוז מרכז';

    for (const id of uniqueIds) {
      const report = db.prepare(`
        SELECT r.*, u.full_name, u.id_number, u.school_code, u.district
        FROM reports r
        JOIN users u ON r.user_id = u.id
        WHERE r.id = ?
      `).get(id);

      if (!report) {
        skipped.push({ id, reason: 'דוח לא נמצא.' });
        continue;
      }

      if (String(report.status || '').toLowerCase() === 'draft') {
        skipped.push({ id, reason: 'לא ניתן לאשר דוח שנמצא במצב טיוטה.' });
        continue;
      }

      if (report.status === 'approved_for_payment') {
        skipped.push({ id, reason: 'הדוח כבר אושר לתשלום.' });
        continue;
      }

      if (report.status !== 'supervisor_approved') {
        skipped.push({ id, reason: 'ניתן לאשר לתשלום רק דוחות שאושרו על ידי המנחה המחוזי.' });
        continue;
      }

      const days = db.prepare('SELECT * FROM report_days WHERE report_id = ? ORDER BY day_number ASC').all(id);
      const signResult = signReport(report, days, 'admin', signerName);

      db.prepare(`
        UPDATE reports
        SET
          status = ?,
          admin_notes = ?,
          digital_signature_id = ?,
          signature_hash = ?,
          signature_data = ?,
          signed_by_role = 'admin',
          signed_at = ?,
          updated_at = ?
        WHERE id = ?
      `).run(
        'approved_for_payment',
        admin_notes ? admin_notes.trim() : report.admin_notes,
        signResult.signatureId,
        signResult.signatureHash,
        signResult.signatureData,
        signResult.signedAt,
        now,
        id
      );

      db.prepare(`
        INSERT INTO audit_logs (id, report_id, action, performed_by_user_id, performed_by_name, details, timestamp)
        VALUES (?, ?, 'admin_approved_payment', ?, ?, ?, ?)
      `).run(
        `aud_${crypto.randomUUID()}`,
        id,
        admin_user_id || null,
        signerName,
        `אישור מרוכז סופי לתשלום שכר וחתימה דיגיטלית RSA (מזהה: ${signResult.signatureId})`,
        now
      );

      approved.push({
        id,
        signatureId: signResult.signatureId,
        signatureHash: signResult.signatureHash,
        signedAt: signResult.signedAt
      });
    }

    return res.json({
      success: true,
      approvedCount: approved.length,
      skippedCount: skipped.length,
      approved,
      skipped,
      message: approved.length > 0
        ? `אושרו בהצלחה ${approved.length} דוחות לתשלום שכר ונחתמו בחתימה דיגיטלית מאובטחת.`
        : 'לא נמצאו דוחות תקינים לאישור.'
    });
  } catch (err) {
    console.error('Admin bulk approve payment error:', err);
    return res.status(500).json({ success: false, error: 'שגיאה באישור המרוכז לתשלום.' });
  }
});

/**
 * POST /api/admin/reports/:id/approve-payment
 * Final approval for payment - triggers RSA 2048-bit digital signing!
 */
router.post('/reports/:id/approve-payment', (req, res) => {
  try {
    const { id } = req.params;
    const { admin_user_id, admin_name, admin_notes } = req.body || {};

    const report = db.prepare(`
      SELECT r.*, u.full_name, u.id_number, u.school_code, u.district
      FROM reports r
      JOIN users u ON r.user_id = u.id
      WHERE r.id = ?
    `).get(id);

    if (!report) {
      return res.status(404).json({ success: false, error: 'דוח לא נמצא.' });
    }

    if (String(report.status || '').toLowerCase() === 'draft') {
      return res.status(400).json({
        success: false,
        error: 'לא ניתן לאשר דוח שנמצא במצב טיוטה. הדוח חייב להישלח על ידי המורה תחילה.'
      });
    }

    if (report.status !== 'supervisor_approved' && report.status !== 'approved_for_payment') {
      return res.status(400).json({
        success: false,
        error: 'ניתן לאשר לתשלום רק דוחות שאושרו על ידי המנחה המחוזי.'
      });
    }

    const days = db.prepare('SELECT * FROM report_days WHERE report_id = ? ORDER BY day_number ASC').all(id);

    // Perform Cryptographic RSA 2048-bit Digital Signing
    const signResult = signReport(
      report,
      days,
      'admin',
      admin_name || 'רונן - ממונה מחוז מרכז'
    );

    const now = new Date().toISOString().replace('T', ' ').substring(0, 19);

    // Update Report with Signature & Status
    db.prepare(`
      UPDATE reports
      SET
        status = 'approved_for_payment',
        admin_notes = ?,
        digital_signature_id = ?,
        signature_hash = ?,
        signature_data = ?,
        signed_by_role = 'admin',
        signed_at = ?,
        updated_at = ?
      WHERE id = ?
    `).run(
      admin_notes ? admin_notes.trim() : report.admin_notes,
      signResult.signatureId,
      signResult.signatureHash,
      signResult.signatureData,
      signResult.signedAt,
      now,
      id
    );

    // Audit log
    db.prepare(`
      INSERT INTO audit_logs (id, report_id, action, performed_by_user_id, performed_by_name, details, timestamp)
      VALUES (?, ?, 'admin_approved_payment', ?, ?, ?, ?)
    `).run(
      `aud_${crypto.randomUUID()}`,
      id,
      admin_user_id || null,
      admin_name || 'רונן - ממונה מחוז מרכז',
      `אישור סופי לתשלום שכר וחתימה דיגיטלית RSA (מזהה: ${signResult.signatureId})`,
      now
    );

    return res.json({
      success: true,
      message: 'הדוח אושר סופית לתשלום שכר ונחתם בחתימה דיגיטלית מאובטחת.',
      signatureId: signResult.signatureId,
      signatureHash: signResult.signatureHash,
      signedAt: signResult.signedAt
    });
  } catch (err) {
    console.error('Admin approve payment error:', err);
    return res.status(500).json({ success: false, error: 'שגיאה באישור לתשלום וחתימה דיגיטלית.' });
  }
});

/**
 * POST /api/admin/reports/:id/return
 * Return report back to teacher or supervisor with notes
 */
router.post('/reports/:id/return', (req, res) => {
  try {
    const { id } = req.params;
    const { target_role, notes, admin_user_id, admin_name } = req.body || {};

    if (!notes || !notes.trim()) {
      return res.status(400).json({ success: false, error: 'חובה להזין נימוק / הערות להחזרת הדוח.' });
    }

    const report = db.prepare('SELECT * FROM reports WHERE id = ?').get(id);
    if (!report) {
      return res.status(404).json({ success: false, error: 'דוח לא נמצא.' });
    }

    const targetStatus = (target_role === 'supervisor') ? 'returned_to_supervisor' : 'returned_to_teacher';
    const targetHebrew = (target_role === 'supervisor') ? 'מנחה מחוזי' : 'מורה';
    const now = new Date().toISOString().replace('T', ' ').substring(0, 19);

    db.prepare(`
      UPDATE reports
      SET
        status = ?,
        admin_notes = ?,
        digital_signature_id = NULL,
        signature_hash = NULL,
        signature_data = NULL,
        signed_at = NULL,
        updated_at = ?
      WHERE id = ?
    `).run(
      targetStatus,
      notes.trim(),
      now,
      id
    );

    // Audit log
    db.prepare(`
      INSERT INTO audit_logs (id, report_id, action, performed_by_user_id, performed_by_name, details, timestamp)
      VALUES (?, ?, 'admin_returned_report', ?, ?, ?, ?)
    `).run(
      `aud_${crypto.randomUUID()}`,
      id,
      admin_user_id || null,
      admin_name || 'רונן - ממונה מחוז מרכז',
      `החזרת דוח ל${targetHebrew}: ${notes.trim()}`,
      now
    );

    return res.json({
      success: true,
      message: `הדוח הוחזר בהצלחה ל${targetHebrew} לצורך תיקון.`
    });
  } catch (err) {
    console.error('Admin return report error:', err);
    return res.status(500).json({ success: false, error: 'שגיאה בהחזרת הדוח.' });
  }
});

/**
 * GET /api/admin/reports/export
 * Master Excel Export for Super Admin
 */
router.get('/export/master', async (req, res) => {
  try {
    const { district, status, year, month } = req.query;

    let sql = `
      SELECT
        r.*,
        u.full_name as teacher_name,
        u.id_number,
        u.phone as teacher_phone,
        u.email as teacher_email,
        u.school_name,
        u.school_code,
        u.district,
        u.municipality,
        u.job_percentage,
        u.principal_name,
        (SELECT full_name FROM users WHERE id = u.supervisor_id) as supervisor_name,
        COALESCE((SELECT SUM(regular_hours) FROM report_days WHERE report_id = r.id), 0) as total_regular_hours,
        COALESCE((SELECT SUM(absence_hours) FROM report_days WHERE report_id = r.id), 0) as total_absence_hours,
        COALESCE((SELECT SUM(overtime_hours) FROM report_days WHERE report_id = r.id), 0) as total_overtime_hours,
        COALESCE((SELECT COUNT(*) FROM report_days WHERE report_id = r.id AND supervisor_edited = 1), 0) as supervisor_edited_count,
        COALESCE((SELECT COUNT(*) FROM report_attachments WHERE report_id = r.id), 0) as attachments_count
      FROM reports r
      JOIN users u ON r.user_id = u.id
      WHERE 1=1
    `;

    const params = [];

    if (district) {
      sql += ' AND u.district = ?';
      params.push(district);
    }
    if (status) {
      sql += ' AND r.status = ?';
      params.push(status);
    }
    if (year) {
      sql += ' AND r.year = ?';
      params.push(parseInt(year, 10));
    }
    if (month) {
      sql += ' AND r.month = ?';
      params.push(parseInt(month, 10));
    }

    sql += ' ORDER BY r.year DESC, r.month DESC, u.district ASC, u.full_name ASC';

    const reports = db.prepare(sql).all(params);
    const title = `ריכוז כלל דוחות שעות פעילות חודשי של"ח`;

    const excelBuffer = await generateReportsSummaryExcel(reports, title);
    const fileName = `Shalah_Master_Reports_Export_${Date.now()}.xlsx`;

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    return res.send(excelBuffer);
  } catch (err) {
    console.error('Admin export error:', err);
    return res.status(500).json({ success: false, error: 'שגיאה בייצוא קובץ אקסל ארצי.' });
  }
});

/**
 * GET /api/admin/supervisors
 * List all district supervisors (optionally filtered by district)
 */
router.get('/supervisors', (req, res) => {
  try {
    const { district } = req.query;
    const cleanDist = district ? String(district).trim().replace(/^מחוז\s+/, '') : '';

    let sql = `
      SELECT id, full_name, id_number, phone, email, district
      FROM users
      WHERE role = 'supervisor'
    `;
    const params = [];
    if (cleanDist && cleanDist !== 'ארצי') {
      sql += ' AND (district = ? OR district = ?)';
      params.push(cleanDist, `מחוז ${cleanDist}`);
    }
    sql += ' ORDER BY full_name ASC';

    const supervisors = db.prepare(sql).all(params);

    return res.json({ success: true, supervisors });
  } catch (err) {
    console.error('Get supervisors error:', err);
    return res.status(500).json({ success: false, error: 'שגיאה בשליפת רשימת מנחים.' });
  }
});

/**
 * GET /api/admin/users
 * List all teachers and supervisors in the district (optionally filtered by district)
 */
router.get('/users', (req, res) => {
  try {
    const { district } = req.query;
    const cleanDist = district ? String(district).trim().replace(/^מחוז\s+/, '') : '';

    let sql = `
      SELECT
        u.id, u.role, u.id_number, u.phone, u.full_name, u.email,
        u.school_code, u.school_name, u.district, u.municipality,
        u.job_percentage, u.consent_signed, u.supervisor_id,
        (SELECT full_name FROM users WHERE id = u.supervisor_id) as supervisor_name,
        u.created_at
      FROM users u
      WHERE u.role IN ('teacher', 'supervisor')
    `;
    const params = [];
    if (cleanDist && cleanDist !== 'ארצי') {
      sql += ' AND (u.district = ? OR u.district = ?)';
      params.push(cleanDist, `מחוז ${cleanDist}`);
    }
    sql += `
      ORDER BY
        CASE u.role WHEN 'supervisor' THEN 1 ELSE 2 END,
        u.full_name ASC
    `;

    const users = db.prepare(sql).all(params);

    return res.json({ success: true, users });
  } catch (err) {
    console.error('Get admin users error:', err);
    return res.status(500).json({ success: false, error: 'שגיאה בשליפת רשימת משתמשים.' });
  }
});

/**
 * POST /api/admin/create-user
 * Create a new teacher or supervisor in the system
 */
router.post('/create-user', async (req, res) => {
  try {
    const {
      role,
      first_name,
      last_name,
      username,
      password,
      phone,
      supervisor_id,
      school_name,
      school_code,
      district = 'מרכז',
      municipality,
      email,
      job_percentage = 100
    } = req.body || {};

    if (!role || !['teacher', 'supervisor', 'admin', 'site_admin'].includes(role)) {
      return res.status(400).json({ success: false, error: 'חובה לבחור תפקיד תקין (ממונה, מנחה או מורה).' });
    }

    if (!first_name || !first_name.trim()) {
      return res.status(400).json({ success: false, error: 'חובה להזין שם פרטי.' });
    }

    if (!last_name || !last_name.trim()) {
      return res.status(400).json({ success: false, error: 'חובה להזין שם משפחה.' });
    }

    if (!username || !username.trim()) {
      return res.status(400).json({ success: false, error: 'חובה להזין שם משתמש.' });
    }

    if (!password || !password.trim()) {
      return res.status(400).json({ success: false, error: 'חובה להזין סיסמה.' });
    }

    if (role === 'teacher' && !supervisor_id) {
      return res.status(400).json({ success: false, error: 'עבור מורה חובה לבחור שיוך למנחה מחוזי מתוך הרשימה.' });
    }

    const cleanUsername = username.trim();
    const cleanPassword = password.trim();
    const cleanPhone = phone ? phone.trim() : '';
    const fullName = `${first_name.trim()} ${last_name.trim()}`;

    // Check if user with this username already exists
    const existing = db.prepare('SELECT id FROM users WHERE id_number = ?').get(cleanUsername);
    if (existing) {
      return res.status(400).json({ success: false, error: 'קיים כבר משתמש עם שם משתמש זה במערכת.' });
    }

    const newUserId = `usr_${role}_${Date.now()}_${crypto.randomUUID().substring(0, 6)}`;
    const now = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const userEmail = email ? email.trim() : `${cleanUsername}@education.gov.il`;

    // Fetch supervisor name if teacher
    let supervisorName = null;
    if (supervisor_id) {
      const sup = db.prepare('SELECT full_name FROM users WHERE id = ?').get(supervisor_id);
      supervisorName = sup ? sup.full_name : null;
    }

    db.prepare(`
      INSERT INTO users (
        id, role, id_number, phone, password, full_name, email,
        school_code, school_name, district, municipality,
        job_percentage, consent_signed, consent_timestamp,
        principal_id, principal_name, principal_email, supervisor_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, NULL, NULL, NULL, ?, ?)
    `).run(
      newUserId,
      role,
      cleanUsername,
      cleanPhone,
      cleanPassword,
      fullName,
      userEmail,
      school_code ? school_code.trim() : null,
      school_name ? school_name.trim() : (role === 'teacher' ? 'תיכון מחוזי מרכז' : null),
      district || 'מרכז',
      municipality ? municipality.trim() : 'מרכז',
      Number(job_percentage) || 100,
      now,
      supervisor_id || null,
      now
    );

    // If teacher, initialize default weekly schedule
    if (role === 'teacher') {
      const days = [
        { dow: 0, hours: 6, field: 0 },
        { dow: 1, hours: 6, field: 0 },
        { dow: 2, hours: 8, field: 1 },
        { dow: 3, hours: 6, field: 0 },
        { dow: 4, hours: 8, field: 1 },
        { dow: 5, hours: 0, field: 0 }
      ];

      for (const d of days) {
        db.prepare(`
          INSERT INTO teacher_schedules (id, user_id, day_of_week, regular_hours, is_field_day)
          VALUES (?, ?, ?, ?, ?)
        `).run(`sch_${newUserId}_${d.dow}`, newUserId, d.dow, d.hours, d.field);
      }
    }

    const roleNameHebrew = role === 'admin' ? 'ממונה' : role === 'supervisor' ? 'מנחה' : role === 'teacher' ? 'מורה' : 'משתמש';

    // Audit log
    db.prepare(`
      INSERT INTO audit_logs (id, report_id, action, performed_by_user_id, performed_by_name, details, timestamp)
      VALUES (?, NULL, 'admin_created_user', 'usr_admin_1', 'מנהל מערכת', ?, ?)
    `).run(
      `aud_${crypto.randomUUID()}`,
      `יצירת ${roleNameHebrew} חדש: ${fullName} (${cleanUsername})`,
      now
    );

    // Save directly to Cloud Firestore
    try {
      await FirestoreDB.saveUser({
        id: cleanUsername,
        id_number: cleanUsername,
        username: cleanUsername,
        password: cleanPassword,
        phone: cleanPhone,
        name: fullName,
        full_name: fullName,
        role,
        email: userEmail,
        schoolCode: school_code ? school_code.trim() : null,
        schoolName: school_name ? school_name.trim() : (role === 'teacher' ? 'תיכון מחוזי מרכז' : null),
        district: district || 'מרכז',
        municipality: municipality ? municipality.trim() : 'מרכז',
        jobScope: Number(job_percentage) || 100,
        supervisorId: supervisor_id || null,
        supervisorName,
        consentSigned: true,
        weeklySchedule: { 0: 6, 1: 6, 2: 8, 3: 6, 4: 8, 5: 0 },
        fieldDays: [2, 4]
      });
    } catch (fsErr) {
      console.warn('Firestore user save warning:', fsErr.message);
    }

    return res.json({
      success: true,
      message: `${roleNameHebrew} ${fullName} נוסף בהצלחה למערכת!`,
      user: {
        id: newUserId,
        role,
        full_name: fullName,
        username: cleanUsername,
        district: district || 'מרכז',
        supervisor_id: supervisor_id || null,
        supervisor_name: supervisorName
      }
    });
  } catch (err) {
    console.error('Create user error:', err);
    return res.status(500).json({ success: false, error: 'שגיאה ביצירת משתמש חדש במערכת.' });
  }
});

/**
 * DELETE /api/admin/reports/:id
 * Permanent deletion of a report and its child items (days, attachments, audit logs)
 */
router.delete('/reports/:id', (req, res) => {
  try {
    const { id } = req.params;
    const { performed_by_name } = req.body || {};

    const report = db.prepare('SELECT * FROM reports WHERE id = ?').get(id);
    if (!report) {
      return res.status(404).json({ success: false, error: 'הדוח לא נמצא במערכת.' });
    }

    // Delete child records
    db.prepare('DELETE FROM report_days WHERE report_id = ?').run(id);
    db.prepare('DELETE FROM report_attachments WHERE report_id = ?').run(id);
    db.prepare('DELETE FROM audit_logs WHERE report_id = ?').run(id);
    db.prepare('DELETE FROM reports WHERE id = ?').run(id);

    const now = new Date().toISOString().replace('T', ' ').substring(0, 19);
    db.prepare(`
      INSERT INTO audit_logs (id, report_id, action, performed_by_user_id, performed_by_name, details, timestamp)
      VALUES (?, NULL, 'site_admin_deleted_report', 'usr_site_admin_1', ?, ?, ?)
    `).run(
      `aud_${crypto.randomUUID()}`,
      performed_by_name || 'מנהל אתר',
      `מחיקת דוח ${id} (שנה: ${report.year}, חודש: ${report.month}) לצמיתות`,
      now
    );

    return res.json({
      success: true,
      message: `הדוח ${id} נמחק בהצלחה מהמערכת לצמיתות.`
    });
  } catch (err) {
    console.error('Delete report error:', err);
    return res.status(500).json({ success: false, error: 'שגיאה במחיקת הדוח.' });
  }
});

/**
 * DELETE /api/admin/users/:id
 * Permanent deletion of a user
 */
router.delete('/users/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!user) {
      return res.status(404).json({ success: false, error: 'משתמש לא נמצא.' });
    }

    db.prepare('DELETE FROM teacher_schedules WHERE user_id = ?').run(id);
    db.prepare('DELETE FROM users WHERE id = ?').run(id);

    try {
      await FirestoreDB.deleteUser(id);
      if (user.id_number) await FirestoreDB.deleteUser(user.id_number);
    } catch (fsErr) {
      console.warn('Firestore user delete warning:', fsErr.message);
    }

    return res.json({
      success: true,
      message: `המשתמש ${user.full_name} נמחק בהצלחה מהמערכת.`
    });
  } catch (err) {
    console.error('Delete user error:', err);
    return res.status(500).json({ success: false, error: 'שגיאה במחיקת המשתמש.' });
  }
});

/**
 * PUT /api/admin/users/:id
 * Update an existing user's details (Teacher, Supervisor, Admin)
 */
router.put('/users/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      first_name,
      last_name,
      full_name,
      phone,
      password,
      email,
      school_code,
      school_name,
      district,
      municipality,
      supervisor_id,
      job_percentage,
      performed_by_name
    } = req.body || {};

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!user) {
      return res.status(404).json({ success: false, error: 'משתמש לא נמצא.' });
    }

    let newFullName = user.full_name;
    if (first_name || last_name) {
      newFullName = `${(first_name || '').trim()} ${(last_name || '').trim()}`.trim();
    } else if (full_name) {
      newFullName = full_name.trim();
    }

    const newPhone = phone !== undefined ? (phone ? String(phone).trim() : '') : user.phone;
    const newPassword = password !== undefined && String(password).trim() !== '' ? String(password).trim() : (user.password || user.phone);
    const newEmail = email !== undefined ? (email ? email.trim() : null) : user.email;
    const newSchoolCode = school_code !== undefined ? (school_code ? school_code.trim() : null) : user.school_code;
    const newSchoolName = school_name !== undefined ? (school_name ? school_name.trim() : null) : user.school_name;
    const newDistrict = district !== undefined ? district : user.district;
    const newMunicipality = municipality !== undefined ? (municipality ? municipality.trim() : null) : user.municipality;
    const newSupervisorId = supervisor_id !== undefined ? (supervisor_id || null) : user.supervisor_id;
    const newJobPercentage = job_percentage !== undefined ? (Number(job_percentage) || user.job_percentage) : user.job_percentage;

    db.prepare(`
      UPDATE users SET
        full_name = ?,
        phone = ?,
        password = ?,
        email = ?,
        school_code = ?,
        school_name = ?,
        district = ?,
        municipality = ?,
        supervisor_id = ?,
        job_percentage = ?
      WHERE id = ?
    `).run(
      newFullName,
      newPhone,
      newPassword,
      newEmail,
      newSchoolCode,
      newSchoolName,
      newDistrict,
      newMunicipality,
      newSupervisorId,
      newJobPercentage,
      id
    );

    const now = new Date().toISOString().replace('T', ' ').substring(0, 19);
    db.prepare(`
      INSERT INTO audit_logs (id, report_id, action, performed_by_user_id, performed_by_name, details, timestamp)
      VALUES (?, NULL, 'admin_updated_user', 'usr_admin_1', ?, ?, ?)
    `).run(
      `aud_${crypto.randomUUID()}`,
      performed_by_name || 'מנהל מערכת',
      `עדכון פרטי משתמש: ${newFullName} (${user.id_number || id})`,
      now
    );

    const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(id);

    try {
      await FirestoreDB.saveUser({
        id: (user.id_number || id),
        id_number: user.id_number || id,
        role: user.role,
        name: newFullName,
        full_name: newFullName,
        phone: newPhone,
        password: newPassword,
        email: newEmail,
        schoolCode: newSchoolCode,
        schoolName: newSchoolName,
        district: newDistrict,
        municipality: newMunicipality,
        supervisorId: newSupervisorId,
        jobScope: newJobPercentage
      });
    } catch (fsErr) {
      console.warn('Firestore user update warning:', fsErr.message);
    }

    return res.json({
      success: true,
      message: `פרטי המשתמש ${newFullName} עודכנו בהצלחה.`,
      user: updatedUser
    });
  } catch (err) {
    console.error('Update user error:', err);
    return res.status(500).json({ success: false, error: 'שגיאה בעדכון פרטי המשתמש.' });
  }
});

module.exports = router;
