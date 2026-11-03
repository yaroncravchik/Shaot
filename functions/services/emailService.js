const nodemailer = require('nodemailer');

const GMAIL_USER = process.env.GMAIL_USER || 'shalah.system.reports@gmail.com';
const GMAIL_APP_PASS = process.env.GMAIL_APP_PASS || 'wyquhnabgmktkuhs';

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: GMAIL_USER,
    pass: GMAIL_APP_PASS
  }
});

function sanitizeEmailAddress(email) {
  if (!email || typeof email !== 'string') return '';
  return email
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '')
    .replace(/[\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]/g, '')
    .replace(/\s+/g, '')
    .trim();
}

function isPlaceholderEmail(email) {
  const clean = sanitizeEmailAddress(email).toLowerCase();
  if (!clean || !clean.includes('@')) return true;
  const placeholders = new Set([
    'principal@school.gov.il',
    'principal@rabin-kfs.org.il',
    'principal.test@school.org.il',
    'teacher@school.org.il'
  ]);
  return placeholders.has(clean);
}

function pickValidPrincipalEmail(...candidates) {
  // 1. Prefer first non-placeholder, non-system real email
  for (const cand of candidates) {
    const clean = sanitizeEmailAddress(cand);
    if (clean && clean.includes('@') && !isPlaceholderEmail(clean) && clean.toLowerCase() !== 'shalah.system.reports@gmail.com') {
      return clean;
    }
  }
  // 2. Next allow shalah.system.reports@gmail.com if explicitly configured
  for (const cand of candidates) {
    const clean = sanitizeEmailAddress(cand);
    if (clean && clean.includes('@') && !isPlaceholderEmail(clean)) {
      return clean;
    }
  }
  return 'shalah.system.reports@gmail.com';
}

/**
 * Send rich HTML + plain-text Principal Email directly via Nodemailer SMTP
 */
async function sendPrincipalCustomEmail({ to, subject, text, html }) {
  const cleanTo = sanitizeEmailAddress(to);
  if (!cleanTo || !cleanTo.includes('@')) {
    throw new Error('כתובת דוא"ל מנהל/ת לא תקינה');
  }

  const info = await transporter.sendMail({
    from: `"מערכת דיווח שעות של\\"ח" <${GMAIL_USER}>`,
    to: cleanTo,
    subject,
    text: text || '',
    html: html || ''
  });

  return info;
}

/**
 * Send official Principal Review & Approval Email
 */
async function sendPrincipalApprovalEmail({
  to,
  principalName,
  teacherName,
  teacherId,
  monthName,
  year,
  schoolName,
  schoolCode,
  totalOvertime,
  reviewUrl
}) {
  const cleanTo = sanitizeEmailAddress(to);
  if (!cleanTo || !cleanTo.includes('@')) {
    throw new Error('כתובת דוא"ל מנהל/ת לא תקינה');
  }

  const pName = principalName || 'מנהל/ת בית הספר';
  const tName = teacherName || 'מורה של"ח';
  const tId = teacherId || '';
  const mName = monthName || '';
  const y = year || new Date().getFullYear();
  const sName = schoolName || 'בית הספר';
  const sCode = schoolCode || '';
  const ot = totalOvertime !== undefined ? totalOvertime : 0;
  const link = reviewUrl || `https://shalah-hours-2026.web.app/principal.html`;

  const subject = `אישור דוח שעות פעילות של"ח – ${tName} – חודש ${mName} ${y}`;

  const htmlContent = `
    <div dir="rtl" style="font-family: 'Segoe UI', Arial, sans-serif; background-color: #f4f7fa; padding: 25px 15px; color: #0c3058;">
      <div style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #dee2e6; overflow: hidden; box-shadow: 0 4px 14px rgba(0,0,0,0.08);">
        
        <!-- Header -->
        <div style="background: linear-gradient(135deg, #0c3058 0%, #1e40af 100%); color: #ffffff; padding: 22px 28px;">
          <h2 style="margin: 0; font-size: 20px; font-weight: 700;">מערכת דיווח שעות פעילות חודשית – של"ח</h2>
          <p style="margin: 6px 0 0 0; font-size: 13px; color: #8dcdff;">משרד החינוך • מנהל חברה ונוער • תחום של"ח וידיעת הארץ</p>
        </div>

        <!-- Body -->
        <div style="padding: 28px;">
          <p style="font-size: 16px; margin-top: 0; line-height: 1.6;">
            שלום <strong>${pName}</strong>,
          </p>
          <p style="font-size: 15px; line-height: 1.6; color: #212529;">
            מצורף לעיונך ולאישורך דוח שעות פעילות חודשי בשל"ח עבור חודש <strong>${mName} ${y}</strong> של המורה <strong>${tName}</strong>${tId ? ` (שם משתמש: ${tId})` : ''}.
          </p>

          <!-- Details Card -->
          <div style="background: #f0f7ff; border-right: 4px solid #007bff; border-radius: 8px; padding: 16px 20px; margin: 22px 0;">
            <div style="font-weight: 700; font-size: 14px; color: #004085; margin-bottom: 8px;">ריכוז פרטי הדוח:</div>
            <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
              <tr>
                <td style="padding: 4px 0; color: #6c757d;">מוסד חינוכי:</td>
                <td style="padding: 4px 0; font-weight: 600;">${sName} ${sCode ? `(${sCode})` : ''}</td>
              </tr>
              <tr>
                <td style="padding: 4px 0; color: #6c757d;">חודש דיווח:</td>
                <td style="padding: 4px 0; font-weight: 600; color: #007bff;">${mName} ${y}</td>
              </tr>
              <tr>
                <td style="padding: 4px 0; color: #6c757d;">שעות נוספות / סיורים:</td>
                <td style="padding: 4px 0; font-weight: 700; color: #28a745;">${ot} שעות</td>
              </tr>
            </table>
          </div>

          <!-- Action Button -->
          <div style="text-align: center; margin: 30px 0;">
            <a href="${link}" style="background-color: #007bff; color: #ffffff; padding: 14px 32px; text-decoration: none; font-size: 16px; font-weight: 700; border-radius: 8px; display: inline-block; box-shadow: 0 4px 8px rgba(0,123,255,0.25);">
              🔍 צפייה בדוח ואישור בלחיצה אחת
            </a>
          </div>

          <p style="font-size: 13px; color: #6c757d; line-height: 1.5; margin-bottom: 0;">
            * קישור זה מאובטח ומאפשר כניסה ישירה לבדיקת הדוח, צפייה בנספחים ואישור דיגיטלי ללא צורך בהתחברות מוקדמת.<br>
            במידה והכפתור אינו נפתח, ניתן להעתיק את הקישור הישיר:<br>
            <a href="${link}" style="color: #007bff; font-size: 12px; word-break: break-all;">${link}</a>
          </p>

          <hr style="border: none; border-top: 1px solid #e9ecef; margin: 24px 0 18px 0;">

          <p style="font-size: 14px; margin: 0; color: #495057;">
            בברכה,<br>
            <strong>${tName}</strong><br>
            <span style="font-size: 13px; color: #6c757d;">מורה לשל"ח וידיעת הארץ</span>
          </p>
        </div>

        <!-- Footer -->
        <div style="background-color: #f8f9fa; border-top: 1px solid #dee2e6; padding: 14px 28px; text-align: center; font-size: 12px; color: #868e96;">
          הודעה זו נשלחה באופן אוטומטי ממערכת דיווח שעות פעילות של"ח – משרד החינוך.
        </div>
      </div>
    </div>
  `;

  const info = await transporter.sendMail({
    from: `"מערכת דיווח שעות של\\"ח" <${GMAIL_USER}>`,
    to: cleanTo,
    subject,
    html: htmlContent
  });

  return info;
}

module.exports = {
  sendPrincipalApprovalEmail,
  sendPrincipalCustomEmail,
  sanitizeEmailAddress,
  isPlaceholderEmail,
  pickValidPrincipalEmail,
  transporter
};
