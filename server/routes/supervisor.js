const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const { db } = require('../db/database');
const { HEBREW_MONTH_NAMES } = require('../services/calendarService');
const { generateReportsSummaryExcel } = require('../services/excelService');

function isAdminApprovedStatus(status) {
  const st = String(status || '').toLowerCase();
  return st === 'approved_paid' || st === 'approved_for_payment';
}

/**
 * GET /api/supervisor/reports/:supervisorId
 * Get all reports for teachers in supervisor's district / assigned teachers
 */
/**
 * GET /api/supervisor/teachers/:supervisorId
 * Get all teachers assigned to this supervisor with schedules and credentials
 */
router.get('/teachers/:supervisorId', (req, res) => {
  try {
    const { supervisorId } = req.params;
    const supervisor = db.prepare('SELECT * FROM users WHERE id = ?').get(supervisorId);
    if (!supervisor) {
      return res.status(404).json({ success: false, error: 'מנחה לא נמצא.' });
    }

    const teachers = db.prepare(`
      SELECT 
        u.id,
        u.role,
        u.id_number,
        u.phone,
        COALESCE(u.password, u.phone) as password,
        u.full_name as name,
        u.email,
        u.school_code as schoolCode,
        u.school_name as schoolName,
        u.district,
        u.municipality,
        u.job_percentage as jobScope,
        u.principal_name as principalName,
        u.principal_email as principalEmail,
        u.supervisor_id as supervisorId,
        sup.full_name as supervisorName
      FROM users u
      LEFT JOIN users sup ON u.supervisor_id = sup.id
      WHERE u.role = 'teacher' AND (u.supervisor_id = ? OR u.district = ?)
      ORDER BY u.full_name ASC
    `).all(supervisorId, supervisorId);

    const getSchedule = db.prepare('SELECT day_of_week, regular_hours, is_field_day FROM teacher_schedules WHERE user_id = ?');

    const result = teachers.map(t => {
      const sched = getSchedule.all(t.id);
      const weeklySchedule = {};
      const fieldDays = [];
      sched.forEach(s => {
        weeklySchedule[s.day_of_week] = s.regular_hours;
        if (s.is_field_day) {
          fieldDays.push(s.day_of_week);
        }
      });

      return {
        ...t,
        weeklySchedule,
        fieldDays
      };
    });

    return res.json({
      success: true,
      supervisor: {
        id: supervisor.id,
        name: supervisor.full_name,
        district: supervisor.district
      },
      teachers: result
    });
  } catch (err) {
    console.error('Supervisor teachers error:', err);
    return res.status(500).json({ success: false, error: 'שגיאה בטעינת מורי המנחה.' });
  }
});

router.get('/reports/:supervisorId', (req, res) => {
  try {
    const { supervisorId } = req.params;
    const { status, year, month, search } = req.query;

    const supervisor = db.prepare('SELECT * FROM users WHERE id = ?').get(supervisorId);
    if (!supervisor) {
      return res.status(404).json({ success: false, error: 'מנחה לא נמצא.' });
    }

    let sql = `
      SELECT
        r.*,
        u.full_name as teacher_name,
        u.id_number,
        u.phone as teacher_phone,
        u.school_name,
        u.school_code,
        u.district,
        u.municipality,
        u.job_percentage,
        u.principal_name,
        COALESCE((SELECT SUM(regular_hours) FROM report_days WHERE report_id = r.id), 0) as total_regular_hours,
        COALESCE((SELECT SUM(absence_hours) FROM report_days WHERE report_id = r.id), 0) as total_absence_hours,
        COALESCE((SELECT SUM(overtime_hours) FROM report_days WHERE report_id = r.id), 0) as total_overtime_hours,
        COALESCE((SELECT COUNT(*) FROM report_days WHERE report_id = r.id AND supervisor_edited = 1), 0) as supervisor_edited_count,
        COALESCE((SELECT COUNT(*) FROM report_attachments WHERE report_id = r.id), 0) as attachments_count
      FROM reports r
      JOIN users u ON r.user_id = u.id
      WHERE (u.supervisor_id = ? OR u.supervisor_id = (SELECT id_number FROM users WHERE id = ?))
    `;

    const params = [supervisorId, supervisorId];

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
    if (search) {
      sql += ' AND (u.full_name LIKE ? OR u.id_number LIKE ? OR u.school_name LIKE ?)';
      const term = `%${search}%`;
      params.push(term, term, term);
    }

    sql += ' ORDER BY r.year DESC, r.month DESC, u.full_name ASC';

    const reports = db.prepare(sql).all(params);

    const formatted = reports.map(r => ({
      ...r,
      month_name_hebrew: HEBREW_MONTH_NAMES[r.month - 1] || r.month
    }));

    return res.json({
      success: true,
      supervisor: {
        id: supervisor.id,
        full_name: supervisor.full_name,
        district: supervisor.district
      },
      reports: formatted
    });
  } catch (err) {
    console.error('Supervisor reports error:', err);
    return res.status(500).json({ success: false, error: 'שגיאה בטעינת דוחות מנחה.' });
  }
});

/**
 * PUT /api/supervisor/reports/:id/edit-hours
 * Inline table edits: sets supervisor_edited=1, preserves original hours & description, updates values & notes
 */
router.put('/reports/:id/edit-hours', (req, res) => {
  try {
    const { id } = req.params;
    const { edits, supervisor_user_id, supervisor_name, supervisor_notes } = req.body || {};

    const report = db.prepare('SELECT * FROM reports WHERE id = ?').get(id);
    if (!report) {
      return res.status(404).json({ success: false, error: 'דוח לא נמצא.' });
    }
    if (isAdminApprovedStatus(report.status)) {
      return res.status(403).json({
        success: false,
        error: 'לא ניתן לערוך דוח שכבר אושר על ידי הממונה. הדוח פתוח לצפייה בלבד.'
      });
    }

    const now = new Date().toISOString().replace('T', ' ').substring(0, 19);

    if (Array.isArray(edits) && edits.length > 0) {
      const getDay = db.prepare('SELECT * FROM report_days WHERE report_id = ? AND day_number = ?');
      const updateDay = db.prepare(`
        UPDATE report_days SET
          overtime_hours = ?,
          absence_hours = ?,
          activity_description = ?,
          supervisor_edited = 1,
          original_overtime_hours = COALESCE(original_overtime_hours, ?),
          original_absence_hours = COALESCE(original_absence_hours, ?),
          original_activity_description = COALESCE(original_activity_description, ?),
          supervisor_note = ?
        WHERE report_id = ? AND day_number = ?
      `);

      edits.forEach(edit => {
        const currentDay = getDay.get(id, edit.day_number);
        if (currentDay) {
          const origOt = currentDay.original_overtime_hours !== null && currentDay.original_overtime_hours !== undefined
            ? currentDay.original_overtime_hours
            : currentDay.overtime_hours;
          const origAbs = currentDay.original_absence_hours !== null && currentDay.original_absence_hours !== undefined
            ? currentDay.original_absence_hours
            : currentDay.absence_hours;
          const origDesc = currentDay.original_activity_description !== null && currentDay.original_activity_description !== undefined
            ? currentDay.original_activity_description
            : (currentDay.activity_description || '');

          const hasOvertimeEdit = edit.overtime_hours !== undefined && edit.overtime_hours !== null && edit.overtime_hours !== '' && Number(edit.overtime_hours) >= 0;
          const hasAbsenceEdit = edit.absence_hours !== undefined && edit.absence_hours !== null && edit.absence_hours !== '' && Number(edit.absence_hours) >= 0;
          const hasDescEdit = edit.activity_description !== undefined || edit.description !== undefined;
          const newDesc = hasDescEdit
            ? String(edit.activity_description !== undefined ? edit.activity_description : edit.description)
            : currentDay.activity_description;

          updateDay.run(
            hasOvertimeEdit ? Math.round(Number(edit.overtime_hours)) : currentDay.overtime_hours,
            hasAbsenceEdit ? Number(edit.absence_hours) : currentDay.absence_hours,
            newDesc,
            origOt,
            origAbs,
            hasDescEdit ? origDesc : currentDay.original_activity_description,
            edit.supervisor_note || currentDay.supervisor_note || null,
            id,
            edit.day_number
          );
        }
      });
    }

    // Update Report supervisor_notes and reset any previous digital signature
    db.prepare(`
      UPDATE reports SET
        supervisor_notes = COALESCE(?, supervisor_notes),
        digital_signature_id = NULL,
        signature_hash = NULL,
        signature_data = NULL,
        signed_by_role = NULL,
        signed_at = NULL,
        updated_at = ?
      WHERE id = ?
    `).run(supervisor_notes || null, now, id);

    // Audit log
    db.prepare(`
      INSERT INTO audit_logs (id, report_id, action, performed_by_user_id, performed_by_name, details, timestamp)
      VALUES (?, ?, 'supervisor_edited', ?, ?, ?, ?)
    `).run(
      `aud_${crypto.randomUUID()}`,
      id,
      supervisor_user_id || null,
      supervisor_name || 'מנחה מחוזי',
      `עריכה ישירה בדוח (עודכנו ${edits ? edits.length : 0} ימים)`,
      now
    );

    return res.json({
      success: true,
      message: 'השינויים עודכנו והודגשו בהצלחה בדוח.'
    });
  } catch (err) {
    console.error('Supervisor edit error:', err);
    return res.status(500).json({ success: false, error: 'שגיאה בעריכת הדוח.' });
  }
});

/**
 * POST /api/supervisor/reports/:id/approve
 * Approve report by Supervisor and pass to Super Admin (Ronen)
 */
router.post('/reports/:id/approve', (req, res) => {
  try {
    const { id } = req.params;
    const { supervisor_user_id, supervisor_name, notes } = req.body || {};

    const report = db.prepare(`
      SELECT r.*, u.district as teacher_district
      FROM reports r
      LEFT JOIN users u ON r.user_id = u.id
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
    if (isAdminApprovedStatus(report.status)) {
      return res.status(403).json({
        success: false,
        error: 'לא ניתן לאשר או לשנות דוח שכבר אושר על ידי הממונה. הדוח פתוח לצפייה בלבד.'
      });
    }

    const targetDistrict = String(report.teacher_district || 'מרכז').trim().replace(/^מחוז\s+/, '') || 'מרכז';
    const districtAdmin = db.prepare(`
      SELECT id, full_name FROM users
      WHERE role = 'admin' AND (district = ? OR district = ?)
      LIMIT 1
    `).get(targetDistrict, `מחוז ${targetDistrict}`);
    const adminLabel = districtAdmin && districtAdmin.full_name
      ? `ממונה מחוז ${targetDistrict} (${districtAdmin.full_name})`
      : `ממונה מחוז ${targetDistrict}`;

    const now = new Date().toISOString().replace('T', ' ').substring(0, 19);

    db.prepare(`
      UPDATE reports SET
        status = 'supervisor_approved',
        supervisor_notes = COALESCE(?, supervisor_notes),
        updated_at = ?
      WHERE id = ?
    `).run(notes || null, now, id);

    // Audit log
    db.prepare(`
      INSERT INTO audit_logs (id, report_id, action, performed_by_user_id, performed_by_name, details, timestamp)
      VALUES (?, ?, 'supervisor_approved', ?, ?, ?, ?)
    `).run(
      `aud_${crypto.randomUUID()}`,
      id,
      supervisor_user_id || null,
      supervisor_name || 'מנחה מחוזי',
      `אישור מנחה מחוזי והעברה לבדיקת ${adminLabel}${notes ? ': ' + notes : ''}`,
      now
    );

    return res.json({
      success: true,
      district: targetDistrict,
      assignedAdmin: districtAdmin ? { id: districtAdmin.id, full_name: districtAdmin.full_name } : null,
      message: `הדוח אושר בהצלחה והועבר לבדיקת ${adminLabel}.`
    });
  } catch (err) {
    console.error('Supervisor approve error:', err);
    return res.status(500).json({ success: false, error: 'שגיאה באישור מנחה.' });
  }
});

/**
 * POST /api/supervisor/reports/:id/return
 * Return report to teacher for fixes with mandatory notes
 */
router.post('/reports/:id/return', (req, res) => {
  try {
    const { id } = req.params;
    const { supervisor_user_id, supervisor_name, notes } = req.body || {};

    if (!notes || !notes.trim()) {
      return res.status(400).json({
        success: false,
        error: 'חובה להזין הנחיות לתיקון בעת החזרת הדוח למורה.'
      });
    }

    const report = db.prepare('SELECT * FROM reports WHERE id = ?').get(id);
    if (!report) {
      return res.status(404).json({ success: false, error: 'דוח לא נמצא.' });
    }
    if (isAdminApprovedStatus(report.status)) {
      return res.status(403).json({
        success: false,
        error: 'לא ניתן לערוך דוח שכבר אושר על ידי הממונה. הדוח פתוח לצפייה בלבד.'
      });
    }

    const now = new Date().toISOString().replace('T', ' ').substring(0, 19);

    // Reset signatures and set returned_to_teacher
    db.prepare(`
      UPDATE reports SET
        status = 'returned_to_teacher',
        supervisor_notes = ?,
        digital_signature_id = NULL,
        signature_hash = NULL,
        signature_data = NULL,
        signed_by_role = NULL,
        signed_at = NULL,
        updated_at = ?
      WHERE id = ?
    `).run(notes.trim(), now, id);

    // Audit log
    db.prepare(`
      INSERT INTO audit_logs (id, report_id, action, performed_by_user_id, performed_by_name, details, timestamp)
      VALUES (?, ?, 'supervisor_returned', ?, ?, ?, ?)
    `).run(
      `aud_${crypto.randomUUID()}`,
      id,
      supervisor_user_id || null,
      supervisor_name || 'מנחה מחוזי',
      `החזרת דוח לתיקון המורה: ${notes.trim()}`,
      now
    );

    return res.json({
      success: true,
      message: 'הדוח הוחזר לתיקון המורה.'
    });
  } catch (err) {
    console.error('Supervisor return error:', err);
    return res.status(500).json({ success: false, error: 'שגיאה בהחזרת דוח.' });
  }
});

/**
 * GET /api/supervisor/reports/export/:supervisorId
 * Export District reports to Excel
 */
router.get('/reports/export/:supervisorId', async (req, res) => {
  try {
    const { supervisorId } = req.params;
    const { year, month } = req.query;

    const supervisor = db.prepare('SELECT * FROM users WHERE id = ?').get(supervisorId);
    if (!supervisor) {
      return res.status(404).json({ success: false, error: 'מנחה לא נמצא.' });
    }

    let sql = `
      SELECT
        r.*,
        u.full_name as teacher_name,
        u.id_number,
        u.phone,
        u.school_name,
        u.school_code,
        u.district,
        COALESCE((SELECT SUM(regular_hours) FROM report_days WHERE report_id = r.id), 0) as total_regular_hours,
        COALESCE((SELECT SUM(absence_hours) FROM report_days WHERE report_id = r.id), 0) as total_absence_hours,
        COALESCE((SELECT SUM(overtime_hours) FROM report_days WHERE report_id = r.id), 0) as total_overtime_hours
      FROM reports r
      JOIN users u ON r.user_id = u.id
      WHERE (u.supervisor_id = ? OR u.supervisor_id = (SELECT id_number FROM users WHERE id = ?))
    `;
    const params = [supervisorId, supervisorId];

    if (year) {
      sql += ' AND r.year = ?';
      params.push(parseInt(year, 10));
    }
    if (month) {
      sql += ' AND r.month = ?';
      params.push(parseInt(month, 10));
    }

    sql += ' ORDER BY r.year DESC, r.month DESC, u.full_name ASC';

    const reports = db.prepare(sql).all(params);
    const title = `ריכוז דוחות שעות של"ח - מחוז ${supervisor.district} (${supervisor.full_name})`;

    const excelBuffer = await generateReportsSummaryExcel(reports, title);
    const fileName = `Shalah_District_${encodeURIComponent(supervisor.district)}_Reports.xlsx`;

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    return res.send(excelBuffer);
  } catch (err) {
    console.error('Supervisor export error:', err);
    return res.status(500).json({ success: false, error: 'שגיאה בייצוא קובץ אקסל.' });
  }
});

module.exports = router;
