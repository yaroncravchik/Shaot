/**
 * Shalah Monthly Activity Hours Reporting System (מערכת דיווח שעות של"ח)
 * API Layer, Mock Database, Calendar/Holiday Service, Excel Export & Utilities
 */

const STORAGE_KEYS = {
  USERS: 'shalah_users_v3',
  REPORTS: 'shalah_reports_v3',
  CURRENT_USER: 'shalah_current_user_v3',
  AUDIT_LOGS: 'shalah_audit_logs_v3'
};

function stripInvisibleChars(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '')
    .replace(/[\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
window.stripInvisibleChars = stripInvisibleChars;

// ==========================================================================
// 1. Israeli Ministry of Education Holidays & Calendar Utilities
// ==========================================================================
const MOE_JEWISH_ELEMENTARY_HOLIDAYS = {
  // 2024 (תשפ"ה)
  '2024-10-02': 'ערב ראש השנה',
  '2024-10-03': 'ראש השנה א׳',
  '2024-10-04': 'ראש השנה ב׳',
  '2024-10-11': 'ערב יום כיפור',
  '2024-10-12': 'יום כיפור',
  '2024-10-16': 'ערב סוכות',
  '2024-10-17': 'חג סוכות',
  '2024-10-18': 'חול המועד סוכות',
  '2024-10-19': 'חול המועד סוכות',
  '2024-10-20': 'חול המועד סוכות',
  '2024-10-21': 'חול המועד סוכות',
  '2024-10-22': 'חול המועד סוכות',
  '2024-10-23': 'הושענא רבה',
  '2024-10-24': 'שמחת תורה',
  '2024-12-27': 'חופשת חנוכה',
  '2024-12-28': 'חופשת חנוכה',
  '2024-12-29': 'חופשת חנוכה',
  '2024-12-30': 'חופשת חנוכה',
  '2024-12-31': 'חופשת חנוכה',

  // 2025 (תשפ"ה - תשפ"ו)
  '2025-01-01': 'חופשת חנוכה',
  '2025-01-02': 'חופשת חנוכה - זאת חנוכה',
  '2025-03-13': 'תענית אסתר',
  '2025-03-14': 'חג פורים',
  '2025-03-15': 'שושן פורים',
  '2025-03-16': 'חופשת פורים (יסודי)',
  '2025-04-05': 'חופשת פסח',
  '2025-04-06': 'חופשת פסח',
  '2025-04-07': 'חופשת פסח',
  '2025-04-08': 'חופשת פסח',
  '2025-04-09': 'חופשת פסח',
  '2025-04-10': 'חופשת פסח',
  '2025-04-11': 'חופשת פסח',
  '2025-04-12': 'ערב פסח',
  '2025-04-13': 'חג פסח א׳',
  '2025-04-14': 'חול המועד פסח',
  '2025-04-15': 'חול המועד פסח',
  '2025-04-16': 'חול המועד פסח',
  '2025-04-17': 'חול המועד פסח',
  '2025-04-18': 'חול המועד פסח',
  '2025-04-19': 'שביעי של פסח',
  '2025-04-24': 'יום הזיכרון לשואה ולגבורה',
  '2025-04-30': 'יום הזיכרון לחללי מערכות ישראל',
  '2025-05-01': 'יום העצמאות',
  '2025-05-16': 'חופשת ל"ג בעומר (יסודי)',
  '2025-05-26': 'יום ירושלים',
  '2025-06-01': 'ערב שבועות',
  '2025-06-02': 'חג שבועות',
  '2025-06-20': 'סיום שנת הלימודים (על-יסודי)',
  '2025-09-22': 'ערב ראש השנה',
  '2025-09-23': 'ראש השנה א׳',
  '2025-09-24': 'ראש השנה ב׳',
  '2025-09-25': 'צום גדליה',
  '2025-10-01': 'ערב יום כיפור',
  '2025-10-02': 'יום כיפור',
  '2025-10-03': 'חופשת סוכות (גשר יסודי)',
  '2025-10-04': 'חופשת סוכות (גשר יסודי)',
  '2025-10-05': 'חופשת סוכות (גשר יסודי)',
  '2025-10-06': 'ערב סוכות',
  '2025-10-07': 'חג סוכות',
  '2025-10-08': 'חול המועד סוכות',
  '2025-10-09': 'חול המועד סוכות',
  '2025-10-10': 'חול המועד סוכות',
  '2025-10-11': 'חול המועד סוכות',
  '2025-10-12': 'הושענא רבה',
  '2025-10-13': 'שמחת תורה',
  '2025-10-14': 'חופשת סוכות',
  '2025-12-15': 'חנוכה - נר ראשון',
  '2025-12-16': 'חופשת חנוכה',
  '2025-12-17': 'חופשת חנוכה',
  '2025-12-18': 'חופשת חנוכה',
  '2025-12-19': 'חופשת חנוכה',
  '2025-12-20': 'חופשת חנוכה',
  '2025-12-21': 'חופשת חנוכה',
  '2025-12-22': 'חופשת חנוכה - זאת חנוכה',

  // 2026 (תשפ"ו - תשפ"ז)
  '2026-03-02': 'תענית אסתר',
  '2026-03-03': 'חג פורים',
  '2026-03-04': 'שושן פורים',
  '2026-03-24': 'חופשת פסח',
  '2026-03-25': 'חופשת פסח',
  '2026-03-26': 'חופשת פסח',
  '2026-03-27': 'חופשת פסח',
  '2026-03-28': 'חופשת פסח',
  '2026-03-29': 'חופשת פסח',
  '2026-03-30': 'חופשת פסח',
  '2026-03-31': 'חופשת פסח',
  '2026-04-01': 'ערב פסח',
  '2026-04-02': 'חג פסח א׳',
  '2026-04-03': 'חול המועד פסח',
  '2026-04-04': 'חול המועד פסח',
  '2026-04-05': 'חול המועד פסח',
  '2026-04-06': 'חול המועד פסח',
  '2026-04-07': 'חול המועד פסח',
  '2026-04-08': 'שביעי של פסח',
  '2026-04-14': 'יום הזיכרון לשואה ולגבורה',
  '2026-04-21': 'יום הזיכרון לחללי מערכות ישראל',
  '2026-04-22': 'יום העצמאות',
  '2026-05-05': 'חופשת ל"ג בעומר (יסודי)',
  '2026-05-15': 'יום ירושלים',
  '2026-05-21': 'ערב שבועות',
  '2026-05-22': 'חג שבועות',
  '2026-06-20': 'סיום שנת הלימודים (על-יסודי)',
  '2026-09-11': 'ערב ראש השנה',
  '2026-09-12': 'ראש השנה א׳',
  '2026-09-13': 'ראש השנה ב׳',
  '2026-09-14': 'צום גדליה',
  '2026-09-20': 'ערב יום כיפור',
  '2026-09-21': 'יום כיפור',
  '2026-09-22': 'חופשת בין כיפור לסוכות (יסודי)',
  '2026-09-23': 'חופשת בין כיפור לסוכות (יסודי)',
  '2026-09-24': 'חופשת בין כיפור לסוכות (יסודי)',
  '2026-09-25': 'ערב סוכות',
  '2026-09-26': 'חג סוכות',
  '2026-09-27': 'חול המועד סוכות',
  '2026-09-28': 'חול המועד סוכות',
  '2026-09-29': 'חול המועד סוכות',
  '2026-09-30': 'חול המועד סוכות',
  '2026-10-01': 'הושענא רבה',
  '2026-10-02': 'שמחת תורה',
  '2026-10-03': 'חופשת סוכות',
  '2026-12-05': 'חנוכה - נר ראשון',
  '2026-12-06': 'חופשת חנוכה',
  '2026-12-07': 'חופשת חנוכה',
  '2026-12-08': 'חופשת חנוכה',
  '2026-12-09': 'חופשת חנוכה',
  '2026-12-10': 'חופשת חנוכה',
  '2026-12-11': 'חופשת חנוכה',
  '2026-12-12': 'חופשת חנוכה',
  '2026-12-13': 'חופשת חנוכה - זאת חנוכה',

  // 2027 (תשפ"ז)
  '2027-03-22': 'תענית אסתר',
  '2027-03-23': 'חג פורים',
  '2027-03-24': 'שושן פורים',
  '2027-04-13': 'חופשת פסח',
  '2027-04-14': 'חופשת פסח',
  '2027-04-15': 'חופשת פסח',
  '2027-04-16': 'חופשת פסח',
  '2027-04-17': 'חופשת פסח',
  '2027-04-18': 'חופשת פסח',
  '2027-04-19': 'חופשת פסח',
  '2027-04-20': 'חופשת פסח',
  '2027-04-21': 'ערב פסח',
  '2027-04-22': 'חג פסח א׳',
  '2027-04-23': 'חול המועד פסח',
  '2027-04-24': 'חול המועד פסח',
  '2027-04-25': 'חול המועד פסח',
  '2027-04-26': 'חול המועד פסח',
  '2027-04-27': 'חול המועד פסח',
  '2027-04-28': 'שביעי של פסח',
  '2027-05-04': 'יום הזיכרון לשואה ולגבורה',
  '2027-05-11': 'יום הזיכרון לחללי מערכות ישראל',
  '2027-05-12': 'יום העצמאות',
  '2027-05-24': 'חופשת ל"ג בעומר (יסודי)',
  '2027-06-04': 'יום ירושלים',
  '2027-06-10': 'ערב שבועות',
  '2027-06-11': 'חג שבועות',
  '2027-06-20': 'סיום שנת הלימודים (על-יסודי)'
};

const ISRAELI_HOLIDAYS_DB = MOE_JEWISH_ELEMENTARY_HOLIDAYS;

/**
 * Returns vacation/holiday info for a given date:
 * - Summer Vacation: Jewish Post-Elementary (June 21 - August 31)
 * - Other Holidays: Jewish Elementary Schools
 */
function getMoEVacationInfo(year, month, day) {
  const y = parseInt(year, 10);
  const m = parseInt(month, 10);
  const d = parseInt(day, 10);

  // 1. Summer Vacation (החופש הגדול) - per Jewish Post-Elementary Schools (על-יסודי)
  if (m === 7 || m === 8) {
    return {
      isHoliday: true,
      name: 'חופשת קיץ (החופש הגדול)'
    };
  }
  if (m === 6) {
    if (d >= 21) {
      return {
        isHoliday: true,
        name: 'החופש הגדול (על-יסודי)'
      };
    }
    if (d === 20) {
      return {
        isHoliday: false,
        name: 'סיום שנת הלימודים (על-יסודי)'
      };
    }
  }

  // 2. Jewish Elementary School Vacations (חופשות יסודי יהודי)
  const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const holiday = MOE_JEWISH_ELEMENTARY_HOLIDAYS[dateStr];
  if (holiday) {
    return {
      isHoliday: true,
      name: holiday
    };
  }

  return {
    isHoliday: false,
    name: ''
  };
}

/**
 * Returns true if a given date string is during Summer Vacation
 * Summer vacation for Post-Elementary starts June 21 and ends August 31
 */
function isSummerVacation(year, month, day = null) {
  const m = parseInt(month, 10);
  if (m === 7 || m === 8) return true;
  if (m === 6 && day !== null && parseInt(day, 10) >= 21) return true;
  return false;
}


const HEBREW_DAYS_NAME = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי'];
const HEBREW_MONTHS_NAME = [
 'ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני',
 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'
];

/**
 * Returns available reporting months according to the rule:
 * On the 5th of each month, the report for that month opens for reporting.
 * Past months remain open for reporting/viewing.
 * Range: from latest unlocked month down to June 2026.
 */
function getAvailableReportingMonths(baseDate = new Date()) {
  const currentYear = baseDate.getFullYear();
  const currentMonth = baseDate.getMonth() + 1; // 1-12
  const currentDay = baseDate.getDate();

  let latestYear = currentYear;
  let latestMonth = currentMonth;
  if (currentDay < 5) {
    latestMonth -= 1;
    if (latestMonth < 1) {
      latestMonth = 12;
      latestYear -= 1;
    }
  }

  const months = [];
  let curY = latestYear;
  let curM = latestMonth;
  const earliestYear = 2026;
  const earliestMonth = 6; // June 2026

  while (curY > earliestYear || (curY === earliestYear && curM >= earliestMonth)) {
    const isCurrent = (curY === latestYear && curM === latestMonth);
    const mName = HEBREW_MONTHS_NAME[curM - 1] || curM;
    months.push({
      year: curY,
      month: curM,
      monthKey: `${curY}-${String(curM).padStart(2, '0')}`,
      label: `${mName} ${curY}${isCurrent ? ' (חודש נוכחי)' : ''}`,
      isCurrent,
      isPast: !isCurrent,
      isFuture: false,
      isSelectable: true
    });

    curM--;
    if (curM < 1) {
      curM = 12;
      curY--;
    }
  }

  if (months.length === 0) {
    months.push({
      year: 2026,
      month: 6,
      monthKey: '2026-06',
      label: 'יוני 2026 (חודש נוכחי)',
      isCurrent: true,
      isPast: false,
      isFuture: false,
      isSelectable: true
    });
  }

  return months;
}

function isMonthOpenForReporting(year, month, checkDate = new Date()) {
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
    return false;
  }
  return true;
}

// Status metadata & labels
const REPORT_STATUSES = {
 draft: { label: 'טיוטה', badgeClass: 'badge-draft' },
 pending_principal: { label: 'ממתין לאישור מנהל/ת', badgeClass: 'badge-pending-principal' },
 pending_supervisor: { label: 'ממתין לבדיקת מנחה', badgeClass: 'badge-pending-supervisor' },
 supervisor_edited: { label: 'עודכן ע"י מנחה (ממתין לממונה)', badgeClass: 'badge-supervisor-edited' },
 returned: { label: 'הוחזר לתיקון המורה', badgeClass: 'badge-returned' },
 pending_admin: { label: 'ממתין לאישור ממונה', badgeClass: 'badge-pending-supervisor' },
 approved_paid: { label: 'אושר לתשלום (חתום דיגיטלית)', badgeClass: 'badge-approved' }
};

// ==========================================================================
// 2. Mock Initial Seed Data
// ==========================================================================
function getInitialSeedUsers() {
  return [
    {
      id: '012345678',
      phone: '0501234567',
      password: '0501234567',
      name: 'ישראל ישראלי',
      role: 'teacher',
      email: 'israel.i@school.org.il',
      schoolName: 'תיכון יצחק רבין כפר סבא',
      schoolCode: '440123',
      municipality: 'כפר סבא',
      district: 'מרכז',
      jobScope: 100,
      supervisorName: 'דוד לוי',
      supervisorId: '011111111',
      principalName: 'רונית שחר',
      principalEmail: 'shalah.system.reports@gmail.com',
      principalToken: 'PRINCIPAL_TOKEN_KFS_440123',
      fieldDays: [2, 4], // Tuesday, Thursday
      weeklySchedule: { 0: 6, 1: 6, 2: 8, 3: 6, 4: 8, 5: 0 },
      consentSigned: true,
      consentDate: '2026-08-01T08:30:00Z'
    },
    {
      id: '023456789',
      phone: '0522345678',
      password: '0522345678',
      name: 'שרה כהן',
      role: 'teacher',
      email: 'sarah.c@school.org.il',
      schoolName: 'תיכון יצחק רבין כפר סבא',
      schoolCode: '440123',
      municipality: 'כפר סבא',
      district: 'מרכז',
      jobScope: 80,
      supervisorName: 'דוד לוי',
      supervisorId: '011111111',
      principalName: 'רונית שחר',
      principalEmail: 'shalah.system.reports@gmail.com',
      principalToken: 'PRINCIPAL_TOKEN_KFS_440123',
      fieldDays: [1, 3], // Monday, Wednesday
      weeklySchedule: { 0: 5, 1: 7, 2: 5, 3: 7, 4: 0, 5: 0 },
      consentSigned: true,
      consentDate: '2026-08-01T09:15:00Z'
    },
    {
      id: '034567890',
      phone: '0543456789',
      password: '0543456789',
      name: 'אבי מזרחי',
      role: 'teacher',
      email: 'avi.m@golda-pt.org.il',
      schoolName: 'מקיף גולדה מאיר פתח תקווה',
      schoolCode: '440789',
      municipality: 'פתח תקווה',
      district: 'מרכז',
      jobScope: 100,
      supervisorName: 'דוד לוי',
      supervisorId: '011111111',
      principalName: 'אילן דגן',
      principalEmail: 'ilan.d@golda-pt.org.il',
      principalToken: 'PRINCIPAL_TOKEN_PT_440789',
      fieldDays: [2],
      weeklySchedule: { 0: 6, 1: 6, 2: 8, 3: 6, 4: 6, 5: 0 },
      consentSigned: true,
      consentDate: '2026-08-02T10:00:00Z'
    },
    {
      id: '023456781',
      phone: '0523456789',
      password: '0523456789',
      name: 'מיכל לוי',
      role: 'teacher',
      email: 'michal.levi@school.org.il',
      schoolName: 'תיכון רבין כפר סבא',
      schoolCode: '123456',
      municipality: 'כפר סבא',
      district: 'מרכז',
      jobScope: 80,
      supervisorName: 'דוד לוי',
      supervisorId: '011111111',
      principalName: 'רונית שחר',
      principalEmail: 'shalah.system.reports@gmail.com',
      principalToken: 'PRINCIPAL_TOKEN_KFS_440123',
      fieldDays: [2],
      weeklySchedule: { 0: 5, 1: 5, 2: 8, 3: 4, 4: 6, 5: 0 },
      consentSigned: true,
      consentDate: '2026-08-01T08:30:00Z'
    },
    {
      id: '034567812',
      phone: '0541234567',
      password: '0541234567',
      name: 'דניאל כהן',
      role: 'teacher',
      email: 'daniel.c@school.org.il',
      schoolName: 'עירוני א׳ תל אביב',
      schoolCode: '654321',
      municipality: 'תל אביב',
      district: 'תל אביב',
      jobScope: 100,
      supervisorName: 'רחל שלום',
      supervisorId: '056789012',
      principalName: 'יורם פרידמן',
      principalEmail: 'yoram@ironi-a.k12.il',
      principalToken: 'PRINCIPAL_TOKEN_TLV_654321',
      fieldDays: [4],
      weeklySchedule: { 0: 6, 1: 6, 2: 6, 3: 6, 4: 8, 5: 0 },
      consentSigned: true,
      consentDate: '2026-08-02T09:00:00Z'
    },
    {
      id: '034567891',
      phone: '0533456789',
      password: '0533456789',
      name: 'דנה כהן',
      role: 'teacher',
      email: 'dana.cohen@school.org.il',
      schoolName: 'תיכון דרור השרון',
      schoolCode: '440555',
      municipality: 'לב השרון',
      district: 'מרכז',
      jobScope: 100,
      supervisorName: 'דוד לוי',
      supervisorId: '011111111',
      principalName: 'רונית שחר',
      principalEmail: 'shalah.system.reports@gmail.com',
      principalToken: 'PRINCIPAL_TOKEN_KFS_440123',
      fieldDays: [1, 3],
      weeklySchedule: { 0: 6, 1: 8, 2: 6, 3: 8, 4: 4, 5: 0 },
      consentSigned: true,
      consentDate: '2026-08-02T10:00:00Z'
    },
    {
      id: 'test_tch_user',
      phone: '0503334455',
      password: '0503334455',
      name: 'מורה בדיקה',
      role: 'teacher',
      email: 'test.tch@school.org.il',
      schoolName: 'תיכון דרום',
      schoolCode: '778899',
      municipality: 'באר שבע',
      district: 'דרום',
      jobScope: 100,
      supervisorName: 'מנחה בדיקה',
      supervisorId: 'test_sup_user',
      principalName: 'מנהל בדיקה',
      principalEmail: 'principal.test@school.org.il',
      principalToken: 'PRINCIPAL_TOKEN_TEST',
      fieldDays: [2, 4],
      weeklySchedule: { 0: 6, 1: 6, 2: 8, 3: 6, 4: 8, 5: 0 },
      consentSigned: true,
      consentDate: '2026-08-01T08:00:00Z'
    },
    {
      id: '033333333',
      phone: '0533333333',
      password: '0533333333',
      name: 'רונית שחר (מנהלת)',
      role: 'principal',
      email: 'ronit.s@rabin-kfs.org.il',
      schoolName: 'תיכון יצחק רבין כפר סבא',
      schoolCode: '440123',
      municipality: 'כפר סבא',
      district: 'מרכז',
      token: 'PRINCIPAL_TOKEN_KFS_440123'
    },
    {
      id: '011111111',
      phone: '0521111111',
      password: '0521111111',
      name: 'דוד לוי',
      role: 'supervisor',
      email: 'david.l@education.gov.il',
      district: 'מרכז'
    },
    {
      id: '022222222',
      phone: '0542222222',
      password: '0542222222',
      name: 'ענת פרידמן',
      role: 'supervisor',
      email: 'anat.f@education.gov.il',
      district: 'צפון'
    },
    {
      id: 'דודו',
      username: 'דודו',
      id_number: 'דודו',
      phone: '0547500384',
      password: '1234',
      name: 'דודו זינגר',
      full_name: 'דודו זינגר',
      role: 'supervisor',
      email: 'dudu.z@education.gov.il',
      district: 'מרכז'
    },
    {
      id: '547618877',
      id_number: '547618877',
      phone: '0547618877',
      password: '1234',
      name: 'ליאור קפלן',
      full_name: 'ליאור קפלן',
      role: 'teacher',
      email: 'lior.k@school.org.il',
      schoolName: 'תיכון מחוזי',
      schoolCode: '123456',
      municipality: 'מרכז',
      district: 'מרכז',
      jobScope: 100,
      supervisorName: 'דודו זינגר',
      supervisorId: 'דודו',
      principalName: 'מנהל/ת מוסד',
      principalEmail: 'principal@school.gov.il',
      consentSigned: true,
      fieldDays: [2, 4],
      weeklySchedule: { 0: 6, 1: 6, 2: 8, 3: 6, 4: 8, 5: 0 }
    },
    {
      id: '502472002',
      id_number: '502472002',
      phone: '0502472002',
      password: '1234',
      name: 'מוטי סעדה',
      full_name: 'מוטי סעדה',
      role: 'teacher',
      email: 'motti.s@school.org.il',
      schoolName: 'תיכון מחוזי',
      schoolCode: '123456',
      municipality: 'מרכז',
      district: 'מרכז',
      jobScope: 100,
      supervisorName: 'דודו זינגר',
      supervisorId: 'דודו',
      principalName: 'מנהל/ת מוסד',
      principalEmail: 'principal@school.gov.il',
      consentSigned: true,
      fieldDays: [2, 4],
      weeklySchedule: { 0: 6, 1: 6, 2: 8, 3: 6, 4: 8, 5: 0 }
    },
    {
      id: '099999999',
      phone: '0549999999',
      password: '0549999999',
      name: 'רונן - ממונה מחוז מרכז',
      role: 'admin',
      email: 'ronen.shalah@education.gov.il',
      district: 'מרכז'
    },
    {
      id: 'admin',
      phone: '0500000000',
      password: 'Yaron111',
      name: 'מנהל אתר ראשי',
      role: 'site_admin',
      email: 'admin.master@shalah.org.il',
      district: 'ארצי'
    }
  ];
}

function getInitialSeedReports() {
 return [
 {
 id: 'REP-2026-08-01',
 teacherId: '012345678',
 teacherName: 'ישראל ישראלי',
 schoolName: 'תיכון יצחק רבין כפר סבא',
 schoolCode: '440123',
 district: 'מרכז',
 municipality: 'כפר סבא',
 supervisorName: 'דוד לוי',
 principalName: 'רונית שחר',
 year: 2026,
 month: 8, // August 2026
 status: 'pending_supervisor',
 submittedAt: '2026-08-25T14:30:00Z',
 principalApprovedAt: '2026-08-25T16:45:00Z',
 principalRemarks: 'הדוח נבדק ותואם את תוכנית הסיורים הבית ספרית. מאושר.',
 supervisorRemarks: '',
 adminRemarks: '',
 totalFixedHours: 148,
 totalAbsenceHours: 6,
 totalOvertimeHours: 14,
 totalPayableHours: 156,
 daysData: generateSampleDaysData(2026, 8, { 0: 6, 1: 6, 2: 8, 3: 6, 4: 8, 5: 0 }, [2, 4], [
 { day: 4, overtime: 4, overtimeReason: 'יום שדה', grade: 'ט\'2', desc: 'הדרכת שטח וניווט' },
 { day: 11, overtime: 4, overtimeReason: 'יום שדה', grade: 'י\'1', desc: 'סיור בוטניקה ומורשת' },
 { day: 18, overtime: 6, overtimeReason: 'מסע', grade: 'יא\'3', desc: 'ליווי וניהול מסע' },
 { day: 23, absence: 6, absenceReason: 'מחלה', desc: 'אישור מחלה מצורף' }
 ]),
 attachments: [
 { name: 'ishur_machala_23_08.pdf', size: '245 KB', type: 'application/pdf', uploadDate: '2026-08-25' },
 { name: 'sikm_masaa_har_yerushalayim.pdf', size: '1.2 MB', type: 'application/pdf', uploadDate: '2026-08-25' }
 ],
 auditHistory: [
 { date: '2026-08-25 14:30', user: 'ישראל ישראלי (מורה)', action: 'הגשת דוח חודשי לאישור מנהלת' },
 { date: '2026-08-25 16:45', user: 'רונית שחר (מנהלת)', action: 'אישור וחתימה דיגיטלית של מנהלת בי"ס' }
 ]
 },
 {
 id: 'REP-2026-07-02',
 teacherId: '012345678',
 teacherName: 'ישראל ישראלי',
 schoolName: 'תיכון יצחק רבין כפר סבא',
 schoolCode: '440123',
 district: 'מרכז',
 municipality: 'כפר סבא',
 supervisorName: 'דוד לוי',
 principalName: 'רונית שחר',
 year: 2026,
 month: 7, // July 2026
 status: 'approved_paid',
 submittedAt: '2026-07-28T10:00:00Z',
 principalApprovedAt: '2026-07-28T12:00:00Z',
 supervisorApprovedAt: '2026-07-29T09:30:00Z',
 adminApprovedAt: '2026-07-30T11:20:00Z',
 signatureId: 'SIG-2026-07-948217',
 rsaFingerprint: 'RSA-2048: SHA256:7f3b89e1a2c943df890b23049182374acb01928374',
 totalFixedHours: 130,
 totalAbsenceHours: 0,
 totalOvertimeHours: 16,
 totalPayableHours: 146,
 daysData: generateSampleDaysData(2026, 7, { 0: 6, 1: 6, 2: 8, 3: 6, 4: 8, 5: 0 }, [2, 4], [
 { day: 7, overtime: 6, overtimeReason: 'מש"צים', grade: 'ט\'-י\'', desc: 'הכשרת מש"צים צעירים' },
 { day: 14, overtime: 5, overtimeReason: 'אחר', grade: 'צוות', desc: 'בדיקת בטיחות מסלול' },
 { day: 21, overtime: 5, overtimeReason: 'גיחה', grade: 'י\'2', desc: 'הדרכת שדה מעשית' }
 ]),
 attachments: [
 { name: 'mischazim_seminar_list.pdf', size: '512 KB', type: 'application/pdf', uploadDate: '2026-07-28' }
 ],
 auditHistory: [
 { date: '2026-07-28 10:00', user: 'ישראל ישראלי (מורה)', action: 'הגשת דוח חודשי' },
 { date: '2026-07-28 12:00', user: 'רונית שחר (מנהלת)', action: 'אישור מנהלת בי"ס' },
 { date: '2026-07-29 09:30', user: 'דוד לוי (מנחה)', action: 'בדיקה ואישור מנחה מחוזי' },
 { date: '2026-07-30 11:20', user: 'רונן (ממונה ארצי)', action: 'אישור סופי להעברה לתשלום וחתימה דיגיטלית RSA-2048' }
 ]
 },
 {
 id: 'REP-2026-08-03',
 teacherId: '023456789',
 teacherName: 'שרה כהן',
 schoolName: 'תיכון יצחק רבין כפר סבא',
 schoolCode: '440123',
 district: 'מרכז',
 municipality: 'כפר סבא',
 supervisorName: 'דוד לוי',
 principalName: 'רונית שחר',
 year: 2026,
 month: 8,
 status: 'supervisor_edited',
 submittedAt: '2026-08-24T11:00:00Z',
 principalApprovedAt: '2026-08-24T15:00:00Z',
 supervisorRemarks: 'עודכנו שעות סיור ביום 12/08 מ-8 ל-5 שעות בהתאם לתקן הפעילות המאושר.',
 totalFixedHours: 110,
 totalAbsenceHours: 0,
 totalOvertimeHours: 9, // originally reported 12
 totalPayableHours: 119,
 daysData: generateSampleDaysData(2026, 8, { 0: 5, 1: 7, 2: 5, 3: 7, 4: 0, 5: 0 }, [1, 3], [
 { day: 5, overtime: 4, overtimeReason: 'יום שדה', grade: 'ט\'1', desc: 'סיור ופעילות גיאוגרפית' },
 { day: 12, overtime: 5, originalOvertime: 8, overtimeReason: 'יום שדה', grade: 'ט\'3', desc: 'הכנת מסלול', supervisorEdited: true, editNote: 'תוקן מ-8 שעות ל-5 שעות ע"י המנחה דוד לוי' }
 ]),
 attachments: [],
 auditHistory: [
 { date: '2026-08-24 11:00', user: 'שרה כהן (מורה)', action: 'הגשת דוח' },
 { date: '2026-08-24 15:00', user: 'רונית שחר (מנהלת)', action: 'אישור מנהלת' },
 { date: '2026-08-25 10:30', user: 'דוד לוי (מנחה)', action: 'עריכה ישירה של שעות נוספות ביום 12/08 ואישור' }
 ]
 },
 {
 id: 'REP-2026-08-04',
 teacherId: '034567890',
 teacherName: 'אבי מזרחי',
 schoolName: 'מקיף גולדה מאיר פתח תקווה',
 schoolCode: '440789',
 district: 'מרכז',
 municipality: 'פתח תקווה',
 supervisorName: 'דוד לוי',
 principalName: 'אילן דגן',
 year: 2026,
 month: 8,
 status: 'pending_principal',
 submittedAt: '2026-08-26T08:00:00Z',
 totalFixedHours: 148,
 totalAbsenceHours: 0,
 totalOvertimeHours: 10,
 totalPayableHours: 158,
 daysData: generateSampleDaysData(2026, 8, { 0: 6, 1: 6, 2: 8, 3: 6, 4: 6, 5: 0 }, [2], [
 { day: 11, overtime: 5, overtimeReason: 'יום שדה', grade: 'י\'2', desc: 'סיור מקורות הירקון' },
 { day: 18, overtime: 5, overtimeReason: 'אחר', grade: 'ט\'1-ט\'3', desc: 'ערב מורשת ואש' }
 ]),
 attachments: [],
 auditHistory: [
 { date: '2026-08-26 08:00', user: 'אבי מזרחי (מורה)', action: 'הגשת דוח חודשי לאישור מנהל בי"ס' }
 ]
 }
 ];
}

/**
 * Generate full month days (excluding Saturdays) with default schedule hours and holiday metadata
 */
function generateSampleDaysData(year, month, weeklySchedule = {}, fieldDays = [], overrides = [], scheduleNotes = {}) {
  const daysInMonth = new Date(year, month, 0).getDate();
  const days = [];
  const overrideMap = {};
  overrides.forEach(o => { overrideMap[o.day] = o; });

  for (let d = 1; d <= daysInMonth; d++) {
    const dateObj = new Date(year, month - 1, d);
    const dayOfWeek = dateObj.getDay(); // 0 = Sun, 5 = Fri, 6 = Sat
    if (dayOfWeek === 6) continue; // Skip Saturday per PRD!

    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const vac = getMoEVacationInfo(year, month, d);
    const isHoliday = vac.isHoliday;
    const holidayName = vac.name || '';
    const isFieldDay = Array.isArray(fieldDays) && fieldDays.map(Number).includes(dayOfWeek);
    const rawFixed = weeklySchedule && weeklySchedule[dayOfWeek] !== undefined
      ? weeklySchedule[dayOfWeek]
      : (weeklySchedule && weeklySchedule[String(dayOfWeek)] !== undefined ? weeklySchedule[String(dayOfWeek)] : 0);
    const fixedHours = parseFloat(rawFixed) || 0;

    const ovr = overrideMap[d] || {};

    days.push({
      dayOfMonth: d,
      dayOfWeek: dayOfWeek,
      dayName: HEBREW_DAYS_NAME[dayOfWeek],
      dateStr: dateStr,
      isHoliday: isHoliday,
      holidayName: holidayName,
      isFieldDay: isFieldDay,
      fixedHours: fixedHours,
      absenceHours: ovr.absence || 0,
      absenceReason: ovr.absenceReason || '',
      overtimeHours: ovr.overtime || 0,
      originalOvertime: ovr.originalOvertime || (ovr.supervisorEdited ? ovr.originalOvertime : ovr.overtime || 0),
      overtimeReason: ovr.overtimeReason || '',
      gradeClass: ovr.grade || '',
      description: ovr.desc !== undefined ? ovr.desc : (scheduleNotes[dayOfWeek] || ''),
      supervisorEdited: ovr.supervisorEdited || false,
      editNote: ovr.editNote || ''
    });
  }

  return days;
}

// ==========================================================================
// 3. Database Initializer & Local Storage Wrapper
// ==========================================================================
const ABSENCE_REASONS = ['מחלה', 'מילואים', 'השתלמות', 'חופשה', 'אישי', 'אחר'];
const OVERTIME_REASONS = ['יום שדה', 'יום שדה ארוך', 'גיחה', 'מסע', 'מש"צים', 'הכנה לסוכות', 'הכנה לחנוכה', 'הכנה לפסח', 'הכנה לקיץ', 'אחר'];
const VALID_OVERTIME_REASONS = OVERTIME_REASONS;

function normalizeSingleOvertimeReason(reason) {
  if (!reason || typeof reason !== 'string' || !reason.trim()) return '';
  const r = reason.trim();
  if (VALID_OVERTIME_REASONS.includes(r)) return r;
  if (r.includes('סוכות')) return 'הכנה לסוכות';
  if (r.includes('חנוכה')) return 'הכנה לחנוכה';
  if (r.includes('פסח')) return 'הכנה לפסח';
  if (r.includes('קיץ')) return 'הכנה לקיץ';
  if (r.includes('ארוך')) return 'יום שדה ארוך';
  if (r.includes('שדה') || r.includes('סיור')) return 'יום שדה';
  if (r.includes('גיחה')) return 'גיחה';
  if (r.includes('מסע')) return 'מסע';
  if (r.includes('מש"צ') || r.includes('משצים') || r.includes('מש"צים')) return 'מש"צים';
  return 'אחר';
}

function normalizeOvertimeReason(reason) {
  if (!reason || typeof reason !== 'string' || !reason.trim()) return '';
  const r = reason.trim();
  if (r.includes(' + ') || r.includes(',')) {
    const parts = r.split(/\s*\+\s*|\s*,\s*/).map(p => normalizeSingleOvertimeReason(p)).filter(Boolean);
    return parts.slice(0, 2).join(' + ');
  }
  return normalizeSingleOvertimeReason(r);
}

function safeSetLocalStorage(key, valueStr) {
  try {
    localStorage.setItem(key, valueStr);
    return true;
  } catch (e) {
    try {
      // Strip heavy base64 dataUrl/base64Data from cached reports to free quota
      const rawReports = localStorage.getItem(STORAGE_KEYS.REPORTS);
      if (rawReports) {
        const parsed = JSON.parse(rawReports);
        if (Array.isArray(parsed)) {
          parsed.forEach(rep => {
            if (rep && Array.isArray(rep.attachments)) {
              rep.attachments = rep.attachments.map(a => {
                if (a && (a.dataUrl || a.base64Data)) {
                  const copy = { ...a };
                  delete copy.dataUrl;
                  delete copy.base64Data;
                  return copy;
                }
                return a;
              });
            }
          });
          localStorage.setItem(STORAGE_KEYS.REPORTS, JSON.stringify(parsed));
        }
      }
      localStorage.setItem(key, valueStr);
      return true;
    } catch (e2) {
      if (key !== STORAGE_KEYS.REPORTS) {
        try {
          localStorage.removeItem(STORAGE_KEYS.REPORTS);
          localStorage.setItem(key, valueStr);
          return true;
        } catch (e3) {}
      }
      console.warn('safeSetLocalStorage quota warning for key ' + key + ':', e2);
      return false;
    }
  }
}

if (typeof window !== 'undefined') {
  window.safeSetLocalStorage = safeSetLocalStorage;
}

function initStorage() {
  // Migrate users from previous versions if needed
  if (!localStorage.getItem(STORAGE_KEYS.USERS)) {
    const v2Users = localStorage.getItem('shalah_users_v2');
    if (v2Users) {
      safeSetLocalStorage(STORAGE_KEYS.USERS, v2Users);
    } else {
      safeSetLocalStorage(STORAGE_KEYS.USERS, JSON.stringify(getInitialSeedUsers()));
    }
  } else {
    // Normalize stored users: ensure password and phone are decoupled and properly set
    try {
      const storedUsers = JSON.parse(localStorage.getItem(STORAGE_KEYS.USERS) || '[]');
      let usersUpdated = false;
      let siteAdminFound = false;

      storedUsers.forEach(u => {
        // Ensure every user has both password and phone initialized
        if (!u.password) {
          u.password = u.phone || '';
          usersUpdated = true;
        }

        if (u.role === 'site_admin' || u.role === 'superadmin' || u.id === 'siteadmin' || u.id === 'admin') {
          siteAdminFound = true;
          if (u.id !== 'admin' || u.password !== 'Yaron111' || u.role !== 'site_admin' || u.phone === 'Yaron111') {
            u.id = 'admin';
            u.password = 'Yaron111';
            u.phone = (u.phone && u.phone !== 'Yaron111') ? u.phone : '0500000000';
            u.role = 'site_admin';
            usersUpdated = true;
          }
        }
      });

      if (!siteAdminFound) {
        storedUsers.push({
          id: 'admin',
          phone: '0500000000',
          password: 'Yaron111',
          name: 'מנהל אתר ראשי',
          role: 'site_admin',
          email: 'admin.master@shalah.org.il',
          district: 'ארצי'
        });
        usersUpdated = true;
      }

      if (usersUpdated) {
        safeSetLocalStorage(STORAGE_KEYS.USERS, JSON.stringify(storedUsers));
      }
    } catch (e) {
      // Ignore parse error
    }
  }

  // Migrate reports from previous versions if needed and normalize overtime reasons
  if (!localStorage.getItem(STORAGE_KEYS.REPORTS)) {
    const v2Reports = localStorage.getItem('shalah_reports_v2');
    if (v2Reports) {
      try {
        const parsed = JSON.parse(v2Reports);
        parsed.forEach(rep => {
          if (rep && Array.isArray(rep.daysData)) {
            rep.daysData.forEach(d => {
              if (d && d.overtimeReason) {
                d.overtimeReason = normalizeOvertimeReason(d.overtimeReason);
              }
            });
          }
        });
        safeSetLocalStorage(STORAGE_KEYS.REPORTS, JSON.stringify(parsed));
      } catch (e) {
        safeSetLocalStorage(STORAGE_KEYS.REPORTS, JSON.stringify(getInitialSeedReports()));
      }
    } else {
      safeSetLocalStorage(STORAGE_KEYS.REPORTS, JSON.stringify(getInitialSeedReports()));
    }
  } else {
    // Normalize existing reports in v3
    try {
      const existing = JSON.parse(localStorage.getItem(STORAGE_KEYS.REPORTS) || '[]');
      let updated = false;
      existing.forEach(rep => {
        if (rep && Array.isArray(rep.daysData)) {
          rep.daysData.forEach(d => {
            if (d && d.overtimeReason) {
              const norm = normalizeOvertimeReason(d.overtimeReason);
              if (norm !== d.overtimeReason.trim()) {
                d.overtimeReason = norm;
                updated = true;
              }
            }
          });
        }
      });
      if (updated) {
        safeSetLocalStorage(STORAGE_KEYS.REPORTS, JSON.stringify(existing));
      }
    } catch (e) {
      // Ignore parse error
    }
  }
}

initStorage();

// ==========================================================================
// 4. API Client Object
// ==========================================================================
const API = {
  getMoEVacationInfo(year, month, day) {
    return getMoEVacationInfo(year, month, day);
  },
  isSummerVacation(year, month, day) {
    return isSummerVacation(year, month, day);
  },
  getAvailableMonths(baseDate = new Date()) {
    return getAvailableReportingMonths(baseDate);
  },
  isMonthOpenForReporting(year, month, checkDate = new Date()) {
    return isMonthOpenForReporting(year, month, checkDate);
  },

 // Users & Auth
  isPlaceholderPrincipalEmail(email) {
    if (!email || typeof email !== 'string') return true;
    const clean = email.replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\s]/g, '').toLowerCase();
    if (!clean || !clean.includes('@')) return true;
    return [
      'principal@school.gov.il',
      'principal@rabin-kfs.org.il',
      'principal.test@school.org.il',
      'teacher@school.org.il'
    ].includes(clean);
  },

  pickValidPrincipalEmail(...candidates) {
    const cleanEmail = (e) => String(e || '').replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\s]/g, '').trim();
    for (const cand of candidates) {
      const c = cleanEmail(cand);
      if (c && c.includes('@') && !this.isPlaceholderPrincipalEmail(c) && c.toLowerCase() !== 'shalah.system.reports@gmail.com') {
        return c;
      }
    }
    for (const cand of candidates) {
      const c = cleanEmail(cand);
      if (c && c.includes('@') && !this.isPlaceholderPrincipalEmail(c)) {
        return c;
      }
    }
    return 'shalah.system.reports@gmail.com';
  },

  _savingUserIds: new Set(),

  async syncUsersWithFirestore() {
    if (typeof fetch === 'undefined') return this.getUsers();
    try {
      const res = await fetch('/api/users');
      if (res.ok) {
        const data = await res.json();
        if (data && data.success && Array.isArray(data.users) && data.users.length > 0) {
          const remoteUsers = data.users;
          const localUsers = this.getUsers();
          const strip = (s) => String(s || '').replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '').trim();

          const getTimestampMs = (uObj) => {
            if (!uObj) return 0;
            const candidates = [
              uObj.updatedAt,
              uObj.consentDate,
              uObj.updated_at && typeof uObj.updated_at === 'string' ? uObj.updated_at : null,
              uObj.updated_at && typeof uObj.updated_at._seconds === 'number' ? uObj.updated_at._seconds * 1000 : null,
              uObj.updated_at && typeof uObj.updated_at.seconds === 'number' ? uObj.updated_at.seconds * 1000 : null
            ];
            let maxMs = 0;
            for (const c of candidates) {
              if (c) {
                const ms = typeof c === 'number' ? c : new Date(c).getTime();
                if (!isNaN(ms) && ms > maxMs) maxMs = ms;
              }
            }
            return maxMs;
          };

          const localMap = new Map();
          for (const lu of localUsers) {
            const lKey = strip(lu && (lu.username || lu.id || lu.id_number));
            if (lKey) localMap.set(lKey, lu);
          }

          const mergedMap = new Map();
          for (const u of remoteUsers) {
            const key = strip(u && (u.username || u.id || u.id_number));
            if (key) {
              const normalizedRemote = {
                ...u,
                id: key,
                id_number: key,
                username: u.username || key,
                name: u.name || u.full_name || key,
                full_name: u.full_name || u.name || key,
                password: u.password || u.phone || '',
                passwordChanged: Boolean(u.passwordChanged)
              };
              const existingLocal = localMap.get(key);
              const isCurrentlySaving = this._savingUserIds && this._savingUserIds.has(key);
              const localVer = Number(existingLocal && existingLocal.profileVersion) || 0;
              const remoteVer = Number(normalizedRemote && normalizedRemote.profileVersion) || 0;
              const localTs = getTimestampMs(existingLocal);
              const remoteTs = getTimestampMs(normalizedRemote);

              const localIsNewer = Boolean(
                existingLocal && (
                  isCurrentlySaving ||
                  (localVer > 0 && localVer > remoteVer) ||
                  (localVer === remoteVer && localTs > 0 && localTs > remoteTs)
                )
              );

              if (localIsNewer) {
                const preserved = { ...normalizedRemote, ...existingLocal, id: key, id_number: key, username: existingLocal.username || key };
                mergedMap.set(key, preserved);
                if (!isCurrentlySaving) {
                  // Re-push newer local user state to Firestore so remote catches up
                  fetch('/api/users/' + encodeURIComponent(key), {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(preserved)
                  }).catch(() => {});
                }
              } else {
                mergedMap.set(key, normalizedRemote);
              }
            }
          }

          // Preserve any local-only users not yet in remoteUsers
          for (const [lKey, lu] of localMap.entries()) {
            if (!mergedMap.has(lKey)) {
              mergedMap.set(lKey, lu);
            }
          }

          // Ensure master site_admin account is always available
          if (!mergedMap.has('admin')) {
            mergedMap.set('admin', {
              id: 'admin',
              id_number: 'admin',
              username: 'admin',
              phone: '0500000000',
              password: 'Yaron111',
              name: 'מנהל אתר ראשי',
              full_name: 'מנהל אתר ראשי',
              role: 'site_admin',
              email: 'admin.master@shalah.org.il',
              district: 'ארצי'
            });
          }

          const mergedUsers = Array.from(mergedMap.values());
          safeSetLocalStorage(STORAGE_KEYS.USERS, JSON.stringify(mergedUsers));

          // Also refresh STORAGE_KEYS.CURRENT_USER if logged-in user exists in Firestore
          try {
            const curRaw = localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
            if (curRaw) {
              const cur = JSON.parse(curRaw);
              let curKey = strip(cur && (cur.username || cur.id || cur.id_number));
              if (curKey === '099999999' && mergedMap.has('רונן') && !(this._savingUserIds && this._savingUserIds.has('רונן'))) {
                curKey = 'רונן';
              }
              if (curKey && mergedMap.has(curKey) && !(this._savingUserIds && this._savingUserIds.has(curKey))) {
                const updatedCur = { ...cur, ...mergedMap.get(curKey) };
                safeSetLocalStorage(STORAGE_KEYS.CURRENT_USER, JSON.stringify(updatedCur));
              }
            }
          } catch (e) {}

          return mergedUsers;
        }
      }
    } catch (err) {
      console.warn('Firestore sync failed, using cached users:', err);
    }
    return this.getUsers();
  },

  async syncReportsWithFirestore() {
    if (typeof fetch === 'undefined') return this.getReports();
    try {
      const res = await fetch('/api/reports');
      if (res.ok) {
        const data = await res.json();
        if (data && data.success && Array.isArray(data.reports)) {
          const remoteReports = data.reports;
          const deletedReportIds = new Set(
            Array.isArray(data.deletedReportIds) ? data.deletedReportIds.map(id => String(id)) : []
          );
          const deletingIds = this._deletingReportIds || new Set();
          const localReports = this.getReports();
          const strip = (s) => String(s || '').replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '').trim();

          // 1. Auto-upload ONLY genuinely new/unsynced local reports (_localPendingSync === true)
          //    that are NOT already in Firestore, NOT deleted on the server, and NOT currently being deleted.
          //    Previously synced reports absent from Firestore were deleted remotely and MUST NOT be re-uploaded!
          const remoteIds = new Set(remoteReports.map(r => String(r.id || '')));
          const remotePeriodKeys = new Set(
            remoteReports.map(r => `${strip(r.teacherId)}_${Number(r.year)}_${Number(r.month)}`)
          );
          const unsyncedToRemote = localReports.filter(r => {
            const rid = String(r && r.id || '');
            if (!rid || remoteIds.has(rid) || deletedReportIds.has(rid) || deletingIds.has(rid)) return false;
            if (!r._localPendingSync) return false;
            const periodKey = `${strip(r.teacherId)}_${Number(r.year)}_${Number(r.month)}`;
            if (r.status === 'draft' && remotePeriodKeys.has(periodKey)) {
              return false;
            }
            return true;
          });

          const uploadedIds = new Set();
          if (unsyncedToRemote.length > 0) {
            console.log(`Uploading ${unsyncedToRemote.length} pending local reports to Cloud Firestore...`);
            const batchPayload = unsyncedToRemote.map(r => {
              const clean = { ...r };
              delete clean._localPendingSync;
              return clean;
            });
            const batchRes = await fetch('/api/reports/batch', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ reports: batchPayload })
            }).catch(e => {
              console.warn('Batch upload reports to Firestore failed:', e);
              return null;
            });
            if (batchRes && batchRes.ok) {
              unsyncedToRemote.forEach(r => uploadedIds.add(String(r.id)));
            }
          }

          // 2. Build authoritative report map from Firestore (so remotely deleted reports are removed locally)
          const localById = new Map();
          for (const r of localReports) {
            if (r && r.id) {
              localById.set(String(r.id), r);
            }
          }

          const submittedOrApprovedStatuses = new Set([
            'pending_principal',
            'pending_supervisor',
            'supervisor_edited',
            'pending_admin',
            'approved_paid',
            'supervisor_approved',
            'approved_for_payment'
          ]);
          const getEffectiveTimestamp = (rep) => {
            if (!rep) return 0;
            const candidates = [
              rep.updatedAt,
              rep.adminApprovedAt,
              rep.supervisorApprovedAt,
              rep.principalApprovedAt,
              rep.submittedAt
            ];
            let maxMs = 0;
            for (const ts of candidates) {
              if (!ts) continue;
              const ms = new Date(ts).getTime();
              if (!isNaN(ms) && ms > maxMs) maxMs = ms;
            }
            return maxMs;
          };

          const mergedMap = new Map();
          for (const r of remoteReports) {
            if (r && r.id) {
              const key = String(r.id);
              if (deletedReportIds.has(key) || deletingIds.has(key)) continue;
              const existingLocal = localById.get(key) || {};
              const localTime = getEffectiveTimestamp(existingLocal);
              const remoteTime = getEffectiveTimestamp(r);
              const localIsDraft = String(existingLocal.status || '').toLowerCase() === 'draft';
              const remoteIsSubmittedOrApproved = submittedOrApprovedStatuses.has(String(r.status || ''));

              let merged;
              if (localIsDraft && remoteIsSubmittedOrApproved) {
                // Never allow a stale local draft to overwrite an already submitted/approved remote report
                merged = { ...existingLocal, ...r };
              } else if (localTime > 0 && remoteTime > 0 && localTime > remoteTime) {
                merged = { ...r, ...existingLocal };
              } else {
                merged = { ...existingLocal, ...r };
              }
              delete merged._localPendingSync;

              if (
                (!Array.isArray(merged.attachments) || merged.attachments.length === 0) &&
                Array.isArray(existingLocal.attachments) &&
                existingLocal.attachments.length > 0 &&
                existingLocal.updatedAt &&
                (!r.updatedAt || localTime >= remoteTime)
              ) {
                merged.attachments = existingLocal.attachments;
              }
              mergedMap.set(key, merged);
            }
          }

          // Keep only genuinely pending local-only reports (not deleted remotely)
          for (const r of unsyncedToRemote) {
            const rid = String(r.id);
            if (!mergedMap.has(rid)) {
              const kept = { ...r };
              if (uploadedIds.has(rid)) {
                delete kept._localPendingSync;
              }
              mergedMap.set(rid, kept);
            }
          }

          const mergedReports = Array.from(mergedMap.values()).sort((a, b) => {
            const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
            const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
            return timeB - timeA;
          });

          safeSetLocalStorage(STORAGE_KEYS.REPORTS, JSON.stringify(mergedReports));
          return mergedReports;
        }
      }
    } catch (err) {
      console.warn('Firestore reports sync failed, using cached reports:', err);
    }
    return this.getReports();
  },

  getUsers() {
    initStorage();
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.USERS) || '[]');
  },

  getUserById(id) {
    if (!id) return null;
    const cleanTarget = stripInvisibleChars(String(id));
    const users = this.getUsers();
    return users.find(u => {
      if (!u) return false;
      const uid = stripInvisibleChars(String(u.id || ''));
      const uname = stripInvisibleChars(String(u.username || ''));
      const idnum = stripInvisibleChars(String(u.id_number || ''));
      return uid === cleanTarget || uname === cleanTarget || idnum === cleanTarget;
    }) || null;
  },

  getUserByToken(token) {
    const users = this.getUsers();
    return users.find(u => u.token === token || u.principalToken === token) || null;
  },

  /**
   * Synchronize a report's daily fixedHours, isFieldDay, and default scheduleNotes with the teacher's profile schedule,
   * and recalculate totalFixedHours and totalPayableHours.
   */
  applyTeacherScheduleToReport(report, teacher, prevTeacher = null) {
    if (!report || !Array.isArray(report.daysData) || !teacher) return false;

    const sched = (teacher.weeklySchedule && typeof teacher.weeklySchedule === 'object')
      ? teacher.weeklySchedule
      : { 0: 6, 1: 6, 2: 8, 3: 6, 4: 8, 5: 0 };
    const fDays = Array.isArray(teacher.fieldDays) ? teacher.fieldDays.map(Number) : [2, 4];
    const notes = (teacher.scheduleNotes && typeof teacher.scheduleNotes === 'object') ? teacher.scheduleNotes : null;
    const prevNotes = (prevTeacher && prevTeacher.scheduleNotes && typeof prevTeacher.scheduleNotes === 'object')
      ? prevTeacher.scheduleNotes
      : null;

    const defaultSystemNotes = new Set([
      '',
      'שעות הוראה בכיתה',
      "יציאה לסיורי שדה שכבת ט'",
      "יציאה לסיורי שדה שכבת י'",
      'יום חופשי / ללא הוראה'
    ]);

    let changed = false;
    let totalFixed = 0;
    let totalAbsence = 0;
    let totalOvertime = 0;

    report.daysData.forEach(d => {
      const dow = d.dayOfWeek !== undefined && d.dayOfWeek !== null
        ? Number(d.dayOfWeek)
        : (d.dateStr ? new Date(d.dateStr).getDay() : null);

      if (dow !== null && !isNaN(dow) && dow !== 6) {
        const rawFixed = sched[dow] !== undefined ? sched[dow] : sched[String(dow)];
        const newFixed = (rawFixed !== undefined && rawFixed !== null && rawFixed !== '') ? (parseFloat(rawFixed) || 0) : 0;
        const newIsFieldDay = fDays.includes(dow);

        if (Number(d.fixedHours || 0) !== newFixed) {
          d.fixedHours = newFixed;
          changed = true;
        }
        if (Boolean(d.isFieldDay) !== newIsFieldDay) {
          d.isFieldDay = newIsFieldDay;
          changed = true;
        }

        if (notes) {
          const rawNote = notes[dow] !== undefined ? notes[dow] : notes[String(dow)];
          if (rawNote !== undefined) {
            const newNote = String(rawNote || '').trim();
            const oldNote = prevNotes
              ? String(prevNotes[dow] !== undefined ? prevNotes[dow] : (prevNotes[String(dow)] || '')).trim()
              : '';
            const curDesc = String(d.description || '').trim();
            if (curDesc === '' || defaultSystemNotes.has(curDesc) || (oldNote && curDesc === oldNote)) {
              if (curDesc !== newNote) {
                d.description = newNote;
                changed = true;
              }
            }
          }
        }
      }

      totalFixed += parseFloat(d.fixedHours || 0);
      totalAbsence += parseFloat(d.absenceHours || 0);
      totalOvertime += parseFloat(d.overtimeHours || 0);
    });

    const newPayable = Math.max(0, totalFixed - totalAbsence + totalOvertime);
    if (
      Number(report.totalFixedHours || 0) !== totalFixed ||
      Number(report.totalAbsenceHours || 0) !== totalAbsence ||
      Number(report.totalOvertimeHours || 0) !== totalOvertime ||
      Number(report.totalPayableHours || 0) !== newPayable
    ) {
      changed = true;
    }

    report.totalFixedHours = totalFixed;
    report.totalAbsenceHours = totalAbsence;
    report.totalOvertimeHours = totalOvertime;
    report.totalPayableHours = newPayable;

    return changed;
  },

  /**
   * Select the primary report for a given month when duplicates exist (preferring non-draft and most recently updated).
   */
  pickPrimaryMonthlyReport(reportsList) {
    if (!Array.isArray(reportsList) || reportsList.length === 0) return null;
    if (reportsList.length === 1) return reportsList[0];

    const statusPriority = {
      approved_paid: 7,
      supervisor_approved: 6,
      supervisor_edited: 5,
      pending_admin: 5,
      pending_supervisor: 4,
      pending_principal: 3,
      returned: 2,
      draft: 1
    };

    return [...reportsList].sort((a, b) => {
      const pA = statusPriority[a && a.status] || 0;
      const pB = statusPriority[b && b.status] || 0;
      if (pA !== pB) return pB - pA;

      const actA = (parseFloat(a && a.totalOvertimeHours) || 0) + (parseFloat(a && a.totalAbsenceHours) || 0);
      const actB = (parseFloat(b && b.totalOvertimeHours) || 0) + (parseFloat(b && b.totalAbsenceHours) || 0);
      if (actA !== actB) return actB - actA;

      const tA = (a && (a.updatedAt || a.createdAt)) ? new Date(a.updatedAt || a.createdAt).getTime() : 0;
      const tB = (b && (b.updatedAt || b.createdAt)) ? new Date(b.updatedAt || b.createdAt).getTime() : 0;
      return tB - tA;
    })[0];
  },

  saveUser(user) {
    const stripBidi = (s) => String(s || '').replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '').trim();
    if (user && user.principalEmail) {
      user.principalEmail = stripBidi(user.principalEmail).replace(/\s+/g, '');
    }
    if (user && user.email) {
      user.email = stripBidi(user.email).replace(/\s+/g, '');
    }
    const users = this.getUsers();
    const targetId = stripBidi(user.username || user.id || user.id_number || '');
    user.id = targetId;
    user.username = targetId;
    user.id_number = targetId;
    user.updatedAt = new Date().toISOString();

    const idx = users.findIndex(u => stripBidi(u.id) === targetId || (u.id_number && stripBidi(u.id_number) === targetId));
    const prevUser = idx >= 0 ? JSON.parse(JSON.stringify(users[idx])) : null;
    const prevVer = Number(prevUser && prevUser.profileVersion) || 0;
    const incomingVer = Number(user.profileVersion) || 0;
    user.profileVersion = incomingVer > prevVer ? incomingVer : prevVer + 1;

    if (idx >= 0) {
      users[idx] = { ...users[idx], ...user };
    } else {
      users.push(user);
    }
    const savedUserObj = users[idx >= 0 ? idx : users.length - 1];
    safeSetLocalStorage(STORAGE_KEYS.USERS, JSON.stringify(users));

    // Also keep CURRENT_USER in sync if this is the active logged-in user
    try {
      const curRaw = localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
      if (curRaw) {
        const cur = JSON.parse(curRaw);
        const curKey = stripBidi(cur && (cur.username || cur.id || cur.id_number));
        if (curKey && curKey === targetId) {
          safeSetLocalStorage(STORAGE_KEYS.CURRENT_USER, JSON.stringify({ ...cur, ...savedUserObj }));
        }
      }
    } catch (e) {}

    // Cascade updated principal / school info AND weeklySchedule / fieldDays to active reports for this teacher
    const cascadedReportsToSync = [];
    try {
      const reports = JSON.parse(localStorage.getItem(STORAGE_KEYS.REPORTS) || '[]');
      let reportsChanged = false;
      reports.forEach(r => {
        if (stripBidi(r.teacherId) === targetId && (r.status === 'draft' || r.status === 'returned' || r.status === 'pending_principal')) {
          let thisReportChanged = false;
          if (user.principalName && user.principalName !== 'מנהל/ת מוסד' && r.principalName !== user.principalName) {
            r.principalName = user.principalName;
            thisReportChanged = true;
          }
          if (user.principalEmail && !this.isPlaceholderPrincipalEmail(user.principalEmail) && r.principalEmail !== user.principalEmail) {
            r.principalEmail = user.principalEmail;
            thisReportChanged = true;
          }
          if (user.schoolName && r.schoolName !== user.schoolName) {
            r.schoolName = user.schoolName;
            thisReportChanged = true;
          }
          if (user.schoolCode && r.schoolCode !== user.schoolCode) {
            r.schoolCode = user.schoolCode;
            thisReportChanged = true;
          }
          if (user.district && r.district !== user.district) {
            r.district = user.district;
            thisReportChanged = true;
          }
          if (user.municipality && r.municipality !== user.municipality) {
            r.municipality = user.municipality;
            thisReportChanged = true;
          }
          if (user.supervisorName && r.supervisorName !== user.supervisorName) {
            r.supervisorName = user.supervisorName;
            thisReportChanged = true;
          }
          if (user.supervisorId && r.supervisorId !== user.supervisorId) {
            r.supervisorId = user.supervisorId;
            thisReportChanged = true;
          }
          if (user.weeklySchedule || user.fieldDays || user.scheduleNotes) {
            if (this.applyTeacherScheduleToReport(r, savedUserObj, prevUser)) {
              thisReportChanged = true;
            }
          }
          if (thisReportChanged) {
            r.updatedAt = new Date().toISOString();
            reportsChanged = true;
            cascadedReportsToSync.push(r);
          }
        }
      });
      if (reportsChanged) {
        safeSetLocalStorage(STORAGE_KEYS.REPORTS, JSON.stringify(reports));
      }
    } catch (e) {}

    if (typeof fetch !== 'undefined' && targetId) {
      if (this._savingUserIds) this._savingUserIds.add(targetId);
      const promises = [];
      promises.push(
        fetch('/api/users/' + encodeURIComponent(targetId), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(savedUserObj)
        })
          .then(res => (res && res.ok && typeof res.json === 'function') ? res.json() : null)
          .then(data => {
            if (data && data.success && data.user) {
              const remoteSaved = { ...savedUserObj, ...data.user, id: targetId, username: targetId, id_number: targetId };
              const latestUsers = this.getUsers();
              const uIdx = latestUsers.findIndex(u => stripBidi(u.id) === targetId || (u.id_number && stripBidi(u.id_number) === targetId));
              if (uIdx >= 0) {
                latestUsers[uIdx] = { ...latestUsers[uIdx], ...remoteSaved };
              } else {
                latestUsers.push(remoteSaved);
              }
              safeSetLocalStorage(STORAGE_KEYS.USERS, JSON.stringify(latestUsers));
              try {
                const curRaw = localStorage.getItem(STORAGE_KEYS.CURRENT_USER);
                if (curRaw) {
                  const cur = JSON.parse(curRaw);
                  const curKey = stripBidi(cur && (cur.username || cur.id || cur.id_number));
                  if (curKey && curKey === targetId) {
                    safeSetLocalStorage(STORAGE_KEYS.CURRENT_USER, JSON.stringify({ ...cur, ...remoteSaved }));
                  }
                }
              } catch (e2) {}
            }
          })
          .catch(err => console.warn('Firestore user update warning:', err))
          .finally(() => {
            if (this._savingUserIds) this._savingUserIds.delete(targetId);
          })
      );
      cascadedReportsToSync.forEach(rep => {
        if (rep && rep.id) {
          promises.push(
            fetch('/api/reports/' + encodeURIComponent(rep.id), {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(rep)
            }).catch(err => console.warn('Firestore cascaded report update warning:', err))
          );
        }
      });
      this._lastSaveUserPromise = Promise.all(promises);
    } else {
      this._lastSaveUserPromise = Promise.resolve();
    }

    return savedUserObj;
  },

  async saveUserAsync(user) {
    const saved = this.saveUser(user);
    if (this._lastSaveUserPromise) {
      try {
        await Promise.race([
          this._lastSaveUserPromise,
          new Promise(resolve => setTimeout(resolve, 5000))
        ]);
      } catch (e) {
        console.warn('saveUserAsync remote sync warning:', e);
      }
    }
    const targetId = saved && (saved.username || saved.id || saved.id_number);
    return (targetId && this.getUserById(targetId)) || saved;
  },

 // Reports

	getTeachersBySupervisor(supervisor) {
		if (!supervisor) return [];
		const users = this.getUsers();
		const supId = String(typeof supervisor === 'object' ? (supervisor.id || '') : supervisor).trim();
		const supName = String(typeof supervisor === 'object' ? (supervisor.name || supervisor.full_name || '') : '').trim();
		const supPhone = String(typeof supervisor === 'object' ? (supervisor.phone || '') : '').trim();

		return users.filter(u => u.role === 'teacher' && (
			(supId && String(u.supervisorId || '').trim() === supId) ||
			(supPhone && String(u.supervisorId || '').trim() === supPhone) ||
			(supName && String(u.supervisorName || '').trim() === supName) ||
			(supName && u.supervisorName && (u.supervisorName.includes(supName) || supName.includes(u.supervisorName)))
		));
	},


 getReports(filters = {}) {
 initStorage();
 let reports = JSON.parse(localStorage.getItem(STORAGE_KEYS.REPORTS) || '[]');
 
 if (filters.teacherId) {
 reports = reports.filter(r => String(r.teacherId) === String(filters.teacherId));
 }
 if (filters.supervisorName) {
 reports = reports.filter(r => r.supervisorName === filters.supervisorName);
 }
 if (filters.district) {
 reports = reports.filter(r => r.district === filters.district);
 }
 if (filters.status && filters.status !== 'all') {
 reports = reports.filter(r => r.status === filters.status);
 }
 if (filters.month !== undefined && filters.month !== null && filters.month !== '') {
		reports = reports.filter(r => Number(r.month) === parseInt(filters.month, 10));
	}
 if (filters.year !== undefined && filters.year !== null && filters.year !== '') {
		reports = reports.filter(r => Number(r.year) === parseInt(filters.year, 10));
	}

 return reports;
 },

  saveReportLocally(reportData) {
    if (!reportData || !reportData.id) return reportData;
    initStorage();
    const reports = JSON.parse(localStorage.getItem(STORAGE_KEYS.REPORTS) || '[]');
    const idx = reports.findIndex(r => r.id === reportData.id);
    if (idx >= 0) {
      reports[idx] = { ...reports[idx], ...reportData };
    } else {
      reports.unshift(reportData);
    }
    try {
      localStorage.setItem(STORAGE_KEYS.REPORTS, JSON.stringify(reports));
    } catch (e) {
      // Strip inline dataUrl if localStorage quota exceeded
      try {
        reports.forEach(rep => {
          if (Array.isArray(rep.attachments)) {
            rep.attachments = rep.attachments.map(a => {
              if (a && a.dataUrl && (a.url || a.id)) {
                const copy = { ...a };
                delete copy.dataUrl;
                return copy;
              }
              return a;
            });
          }
        });
        localStorage.setItem(STORAGE_KEYS.REPORTS, JSON.stringify(reports));
      } catch (e2) {}
    }
    return reportData;
  },

  getReportById(reportId) {
    initStorage();
    const reports = JSON.parse(localStorage.getItem(STORAGE_KEYS.REPORTS) || '[]');
    return reports.find(r => r.id === reportId) || null;
  },

  async fetchReportById(reportId) {
    if (!reportId) return null;
    try {
      if (typeof fetch !== 'undefined') {
        const res = await fetch('/api/reports/' + encodeURIComponent(reportId));
        if (res.ok) {
          const data = await res.json();
          if (data && data.success && data.report) {
            if (data.customToken && window.FirebaseAuthClient) {
              try {
                await window.FirebaseAuthClient.signInWithCustomToken(data.customToken);
              } catch (authErr) {
                console.warn('Principal Firebase Auth sign-in warning:', authErr);
              }
            }
            this.saveReportLocally(data.report);
            return data.report;
          }
        }
      }
    } catch (e) {
      console.warn('Backend fetchReportById error, fallback to local:', e);
    }
    return this.getReportById(reportId);
  },

  async fetchReportByToken(token) {
    if (!token) return null;
    try {
      if (typeof fetch !== 'undefined') {
        const res = await fetch('/api/principal/review/' + encodeURIComponent(token));
        if (res.ok) {
          const data = await res.json();
          if (data && data.success && data.report) {
            if (data.customToken && window.FirebaseAuthClient) {
              try {
                await window.FirebaseAuthClient.signInWithCustomToken(data.customToken);
              } catch (authErr) {
                console.warn('Principal Firebase Auth sign-in warning:', authErr);
              }
            }
            this.saveReportLocally(data.report);
            return data.report;
          }
        }
      }
    } catch (e) {
      console.warn('Backend fetchReportByToken error:', e);
    }
    const reports = this.getReports();
    return reports.find(r => r.principalToken === token || r.principal_token === token || ('PRINCIPAL_TOKEN_' + r.schoolCode) === token) || null;
  },

 getReportBySignature(sigId) {
		if (!sigId) return null;
		initStorage();
		const cleanSig = String(sigId).trim();
		const reports = JSON.parse(localStorage.getItem(STORAGE_KEYS.REPORTS) || '[]');
		return reports.find(r => (
			(r.signatureId && r.signatureId.trim() === cleanSig) ||
			(r.digitalSignatureId && r.digitalSignatureId.trim() === cleanSig) ||
			(r.id && r.id.trim() === cleanSig)
		)) || null;
	},

  async uploadAttachment(reportId, filePayload) {
    const attId = filePayload.id || `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const payload = { ...filePayload, id: attId };

    if (typeof fetch !== 'undefined' && reportId) {
      try {
        const res = await fetch('/api/upload/' + encodeURIComponent(reportId), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (res.ok) {
          const data = await res.json();
          if (data && data.success && data.attachment) {
            return data.attachment;
          }
        }
      } catch (err) {
        console.warn('Upload attachment API fallback to inline saveReport:', err);
      }
    }

    return {
      id: attId,
      name: payload.name || 'נספח',
      size: payload.size || '',
      sizeBytes: payload.sizeBytes || 0,
      type: payload.type || 'application/pdf',
      uploadDate: payload.uploadDate || new Date().toISOString().slice(0, 10),
      url: `/api/upload/${attId}`,
      dataUrl: payload.dataUrl
    };
  },

  openReportAttachment(reportId, attIndexOrId) {
    let report = reportId ? this.getReportById(reportId) : null;
    if (!report && typeof window !== 'undefined') {
      const candidates = [
        window.currentActiveReport,
        window.currentReport,
        window.activeReviewReport,
        window.activeAdminReviewReport,
        window.activeViewingReport
      ];
      report = candidates.find(r => r && (!reportId || String(r.id) === String(reportId))) || candidates.find(Boolean) || null;
    }

    const attachments = (report && Array.isArray(report.attachments)) ? report.attachments : [];
    let att = null;
    if (typeof attIndexOrId === 'number' || /^\d+$/.test(String(attIndexOrId))) {
      att = attachments[Number(attIndexOrId)];
    }
    if (!att && attIndexOrId) {
      att = attachments.find(a => a && (a.id === attIndexOrId || a.name === attIndexOrId));
    }
    if (!att && typeof attIndexOrId === 'object') {
      att = attIndexOrId;
    }

    if (!att) {
      if (typeof showToast === 'function') showToast('הקובץ המבוקש לא נמצא בדוח זה', 'warning');
      return;
    }

    // 1. If inline dataUrl is available, open via Blob URL
    if (att.dataUrl && typeof att.dataUrl === 'string' && att.dataUrl.startsWith('data:')) {
      try {
        const parts = att.dataUrl.split(',');
        const mimeMatch = parts[0].match(/:(.*?);/);
        const mime = (mimeMatch && mimeMatch[1]) || att.type || 'application/pdf';
        const bstr = atob(parts[1]);
        let n = bstr.length;
        const u8arr = new Uint8Array(n);
        while (n--) {
          u8arr[n] = bstr.charCodeAt(n);
        }
        const blob = new Blob([u8arr], { type: mime });
        const blobUrl = URL.createObjectURL(blob);
        window.open(blobUrl, '_blank');
        return;
      } catch (e) {
        console.warn('Blob open fallback:', e);
      }
    }

    // 2. If server URL or attachment ID is present, open /api/upload/:id with Firebase Auth token
    const targetUrl = att.url || (att.id ? `/api/upload/${encodeURIComponent(att.id)}` : '');
    if (targetUrl) {
      if (window.FirebaseAuthClient && targetUrl.startsWith('/api/upload/')) {
        window.FirebaseAuthClient.getIdToken(false).then((tok) => {
          const sep = targetUrl.includes('?') ? '&' : '?';
          const authedUrl = tok ? `${targetUrl}${sep}authToken=${encodeURIComponent(tok)}` : targetUrl;
          window.open(authedUrl, '_blank');
        }).catch(() => window.open(targetUrl, '_blank'));
      } else {
        window.open(targetUrl, '_blank');
      }
      return;
    }

    // 3. Legacy attachment metadata without file payload
    if (typeof showToast === 'function') {
      showToast(`הקובץ "${att.name || 'נספח'}" צורף בגרסה קודמת ללא תוכן הקובץ. יש לצרף את הקובץ מחדש.`, 'warning');
    }
  },

 saveReport(reportData, options = {}) {
 initStorage();
 const reports = JSON.parse(localStorage.getItem(STORAGE_KEYS.REPORTS) || '[]');
 let report = null;

 // Recalculate summary totals
 let totalFixed = 0;
 let totalAbsence = 0;
 let totalOvertime = 0;

 if (reportData.daysData && Array.isArray(reportData.daysData)) {
 reportData.daysData.forEach(d => {
 const isSupOtEdited = d.supervisorEditedOvertime !== undefined
   ? Boolean(d.supervisorEditedOvertime)
   : (Boolean(d.supervisorEdited) && !d.supervisorEditedDescription);
 const hasTwoReasons = Boolean((d.overtimeReason1 || '').trim() && (d.overtimeReason2 || '').trim());
 if (isSupOtEdited) {
   const editedOt = Math.round(parseFloat(d.overtimeHours || 0));
   d.overtimeHours = editedOt;
   d.overtimeHours1 = editedOt;
   d.overtimeHours2 = 0;
 } else if (hasTwoReasons) {
   const h1 = Math.round(parseFloat(d.overtimeHours1 || 0));
   const h2 = Math.round(parseFloat(d.overtimeHours2 || 0));
   d.overtimeHours1 = h1;
   d.overtimeHours2 = h2;
   d.overtimeHours = h1 + h2;
   d.overtimeReason = `${d.overtimeReason1.trim()} + ${d.overtimeReason2.trim()}`;
 } else if (d.overtimeHours1 !== undefined && !d.overtimeReason2) {
   const h1 = Math.round(parseFloat(d.overtimeHours1 || 0));
   d.overtimeHours1 = h1;
   d.overtimeHours2 = 0;
   d.overtimeHours = h1;
   if (d.overtimeReason1 !== undefined) {
     d.overtimeReason = (d.overtimeReason1 || '').trim();
   }
 }
 totalFixed += parseFloat(d.fixedHours || 0);
 totalAbsence += parseFloat(d.absenceHours || 0);
 totalOvertime += parseFloat(d.overtimeHours || 0);
 });
 }

 reportData.totalFixedHours = totalFixed;
 reportData.totalAbsenceHours = totalAbsence;
 reportData.totalOvertimeHours = totalOvertime;
 reportData.totalPayableHours = Math.max(0, totalFixed - totalAbsence + totalOvertime);
 reportData.attachments = Array.isArray(reportData.attachments) ? reportData.attachments : [];

 const idx = reports.findIndex(r => r.id === reportData.id);
 if (idx >= 0) {
 const existing = reports[idx];
 const protectedStatuses = new Set([
   'pending_principal',
   'pending_supervisor',
   'supervisor_edited',
   'pending_admin',
   'approved_paid',
   'supervisor_approved',
   'approved_for_payment'
 ]);
 if (
   existing &&
   protectedStatuses.has(String(existing.status || '')) &&
   String(reportData.status || '').toLowerCase() === 'draft'
 ) {
   return existing;
 }
 reports[idx] = { ...existing, ...reportData, updatedAt: new Date().toISOString() };
 report = reports[idx];
 } else {
 const newId = reportData.id || `REP-${reportData.year}-${String(reportData.month).padStart(2, '0')}-${Date.now().toString().slice(-4)}`;
 report = {
 ...reportData,
 id: newId,
 createdAt: new Date().toISOString(),
 updatedAt: new Date().toISOString(),
 auditHistory: reportData.auditHistory || [{
 date: formatDateTime(new Date()),
 user: reportData.teacherName || 'מורה',
 action: 'יצירת טיוטת דוח חודשי'
 }]
 };
 reports.unshift(report);
 }

  if (!options.skipRemote) {
    report._localPendingSync = true;
  }
  this.saveReportLocally(report);

  if (!options.skipRemote && typeof fetch !== 'undefined' && report && report.id) {
    const payload = JSON.parse(JSON.stringify(report));
    delete payload._localPendingSync;
    const reportId = String(report.id);
    this._reportSaveQueue = this._reportSaveQueue || {};
    const prevChain = this._reportSaveQueue[reportId] || Promise.resolve();
    this._reportSaveQueue[reportId] = prevChain
      .catch(() => {})
      .then(() => fetch('/api/reports/' + encodeURIComponent(reportId), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }))
      .then(res => {
        if (res.status === 410) {
          // Report was deleted on the server — purge it from local cache
          try {
            const cached = JSON.parse(localStorage.getItem(STORAGE_KEYS.REPORTS) || '[]');
            const filtered = cached.filter(r => r && r.id !== reportId);
            safeSetLocalStorage(STORAGE_KEYS.REPORTS, JSON.stringify(filtered));
          } catch (e) {}
          return null;
        }
        return res.ok ? res.json() : null;
      })
      .then(data => {
        if (data && data.report) {
          // Only overwrite local cache if no newer local write happened after this payload
          const latestLocal = this.getReportById(reportId);
          const latestLocalTime = latestLocal && latestLocal.updatedAt ? new Date(latestLocal.updatedAt).getTime() : 0;
          const payloadTime = payload.updatedAt ? new Date(payload.updatedAt).getTime() : 0;
          if (!latestLocal || latestLocalTime <= payloadTime) {
            const syncedReport = { ...data.report };
            delete syncedReport._localPendingSync;
            this.saveReportLocally(syncedReport);
          }
        }
      })
      .catch(err => console.warn('Firestore report write-through warning:', err));
  }

  return report;
 },

   canSubmitReport(year, month, checkDate = new Date()) {
    // Reporting is open for all active reporting months
    return { allowed: true };
  },

 // Workflow Actions
  getPrincipalReviewUrl(report, teacher) {
    if (!report) return '';
    const schoolCode = (teacher && teacher.schoolCode) || (report && report.schoolCode) || '';
    const token = (teacher && teacher.principalToken) || report.principalToken || (schoolCode ? 'PRINCIPAL_TOKEN_' + schoolCode : 'PRINCIPAL_TOKEN_SCHOOL');
    let baseUrl = '';
    if (typeof window !== 'undefined' && window.location && window.location.origin && window.location.origin !== 'null' && !window.location.origin.startsWith('file:')) {
      const path = window.location.pathname || '';
      const basePath = path.substring(0, path.lastIndexOf('/') + 1);
      baseUrl = window.location.origin + basePath;
    } else {
      baseUrl = 'https://shalah-hours-2026.web.app/';
    }
    if (!baseUrl.endsWith('/')) baseUrl += '/';
    return baseUrl + 'principal.html?token=' + encodeURIComponent(token) + '&reportId=' + encodeURIComponent(report.id);
  },

  logReportAction(reportId, user, actionText) {
    const report = this.getReportById(reportId);
    if (!report) return null;
    report.auditHistory = report.auditHistory || [];
    report.auditHistory.push({
      date: formatDateTime(new Date()),
      user: user ? (user.name + ' (' + (user.role === 'teacher' ? 'מורה' : user.role === 'principal' ? 'מנהל/ת' : user.role === 'supervisor' ? 'מנחה' : 'משתמש') + ')') : 'מערכת',
      action: actionText
    });
    return this.saveReport(report);
  },

  async sendAutomaticPrincipalEmail(report, teacher) {
    if (!report) return { success: false, error: 'דוח לא נמצא' };

    const freshTeacher = (teacher && teacher.id && this.getUserById(teacher.id)) || (report.teacherId && this.getUserById(report.teacherId)) || teacher;
    const effTeacher = freshTeacher ? { ...teacher, ...freshTeacher } : teacher;

    const principalEmail = this.pickValidPrincipalEmail(
      effTeacher && (effTeacher.principalEmail || effTeacher.principal_email),
      teacher && (teacher.principalEmail || teacher.principal_email),
      report.principalEmail,
      report.principal_email
    );

    const principalName = (effTeacher && effTeacher.principalName && effTeacher.principalName !== 'מנהל/ת מוסד' ? effTeacher.principalName : null) ||
                          (report.principalName && report.principalName !== 'מנהל/ת מוסד' ? report.principalName : null) ||
                          (effTeacher && effTeacher.principalName) ||
                          report.principalName ||
                          'מנהל/ת בית הספר';
    const teacherName = (effTeacher && effTeacher.name) || report.teacherName || 'מורה של"ח';
    const teacherId = (effTeacher && (effTeacher.username || effTeacher.id || effTeacher.id_number)) || report.teacherId || '';
    const monthName = HEBREW_MONTHS_NAME[(report.month || 1) - 1] || report.month;
    const year = report.year || new Date().getFullYear();
    const reviewUrl = this.getPrincipalReviewUrl(report, effTeacher);

    // Automatic email sending to principals is disabled; only generate the direct review link
    let totalRegular = 0;
    let totalOvertime = 0;
    let totalAbsence = 0;

    if (Array.isArray(report.daysData)) {
      report.daysData.forEach(d => {
        totalRegular += parseFloat(d.fixedHours || 0);
        totalOvertime += parseFloat(d.overtimeHours || 0);
        totalAbsence += parseFloat(d.absenceHours || 0);
      });
    }

    const emailSubject = `אישור דוח שעות פעילות של"ח – ${teacherName} – חודש ${monthName} ${year}`;
    const emailBody = `שלום ${principalName},

הוגש לאישורך דוח שעות פעילות חודשי בשל"ח עבור חודש ${monthName} ${year} של המורה ${teacherName}${teacherId ? ` (שם משתמש: ${teacherId})` : ''}.
מוסד חינוכי: ${(effTeacher && effTeacher.schoolName) || report.schoolName || ''}

סיכום שעות חודשי:
- שעות קבועות: ${totalRegular}
- שעות נוספות / סיורים: ${totalOvertime}
- שעות היעדרות: ${totalAbsence}

לצפייה מלאה בדוח, הוספת הערות מנהל/ת ואישור בלחיצה אחת:
${reviewUrl}

בברכה,
מערכת דיווח שעות פעילות של"ח וידיעת הארץ`;

    return {
      success: true,
      emailSentSuccessfully: false,
      principalEmail,
      principalName,
      reviewUrl,
      subject: emailSubject,
      body: emailBody
    };
  },

  sendPrincipalNotification(reportId, targetEmail, method = 'email') {
    const report = this.getReportById(reportId);
    if (!report) throw new Error('דוח לא נמצא');
    const actionText = method === 'whatsapp' 
      ? 'שליחת הודעת קישור לאישור מנהל/ת בוואטסאפ'
      : 'שליחת הודעת קישור לאישור מנהל/ת בדוא"ל (' + (targetEmail || 'לפי פרופיל') + ')';
    return this.logReportAction(reportId, Auth.getCurrentUser(), actionText);
  },

  submitReportToPrincipal(reportId, user, checkDate = new Date()) {
 const report = this.getReportById(reportId);
 if (!report) throw new Error('דוח לא נמצא');

 if (report.year && report.month) {
 const eligibility = this.canSubmitReport(report.year, report.month, checkDate);
 if (!eligibility.allowed) {
 throw new Error(eligibility.reason);
 }
 }

 const freshUser = (user && user.id && this.getUserById(user.id)) || (report.teacherId && this.getUserById(report.teacherId)) || user;
 const effUser = freshUser ? { ...user, ...freshUser } : user;

 if (effUser) {
   if (effUser.principalName && (!report.principalName || report.principalName === 'מנהל/ת מוסד' || effUser.principalName !== 'מנהל/ת מוסד')) {
     report.principalName = effUser.principalName;
   }
   const resolvedEmail = this.pickValidPrincipalEmail(
     effUser.principalEmail || effUser.principal_email,
     user && (user.principalEmail || user.principal_email),
     report.principalEmail,
     report.principal_email
   );
   if (resolvedEmail) {
     report.principalEmail = resolvedEmail;
   }
   if (effUser.schoolCode) report.schoolCode = effUser.schoolCode;
   if (effUser.schoolName) report.schoolName = effUser.schoolName;
   if (!report.principalToken) report.principalToken = effUser.principalToken || (effUser.schoolCode ? 'PRINCIPAL_TOKEN_' + effUser.schoolCode : 'PRINCIPAL_TOKEN_SCHOOL');
 }

 const returnToSupervisorDirectly = isReturnedBySupervisor(report);
 report.status = returnToSupervisorDirectly ? 'pending_supervisor' : 'pending_principal';
 report.returnedByRole = null;
 report.submittedAt = new Date().toISOString();
 report.auditHistory = report.auditHistory || [];
 report.auditHistory.push({
 date: formatDateTime(new Date()),
 user: `${effUser ? effUser.name : 'מורה'} (מורה)`,
 action: returnToSupervisorDirectly
   ? 'הגשת דוח מתוקן ישירות לאישור המנחה המחוזי (ללא צורך באישור מנהל/ת מחדש)'
   : 'הגשת הדוח לאישור מנהל/ת בית הספר'
 });

 return this.saveReport(report);
 },

 principalApprove(reportId, principalUser, remarks = '') {
 const report = this.getReportById(reportId);
 if (!report) throw new Error('דוח לא נמצא');

 const alreadySupervisorApproved = Boolean(
   report.supervisorApprovedAt ||
   ['pending_admin', 'supervisor_edited', 'approved_paid', 'supervisor_approved'].includes(report.status)
 );
 if (!alreadySupervisorApproved) {
   report.status = 'pending_supervisor';
 }
 report.principalApprovedAt = new Date().toISOString();
 report.principalRemarks = remarks;
 report.auditHistory = report.auditHistory || [];
 report.auditHistory.push({
 date: formatDateTime(new Date()),
 user: `${(principalUser && principalUser.name) || report.principalName || 'מנהל/ת'} (מנהל/ת)`,
 action: 'אישור וחתימה דיגיטלית של מנהל/ת בי"ס' + (remarks ? `: "${remarks}"` : '')
 });

 return this.saveReport(report);
 },

 async principalApproveAsync(reportId, principalUser, remarks = '') {
   let report = this.getReportById(reportId);
   if (!report) {
     report = await this.fetchReportById(reportId);
   }
   if (!report) throw new Error('דוח לא נמצא');

   const alreadySupervisorApproved = Boolean(
     report.supervisorApprovedAt ||
     ['pending_admin', 'supervisor_edited', 'approved_paid', 'supervisor_approved'].includes(report.status)
   );
   if (!alreadySupervisorApproved) {
     report.status = 'pending_supervisor';
   }
   const nowIso = new Date().toISOString();
   report.principalApprovedAt = nowIso;
   report.updatedAt = nowIso;
   report.principalRemarks = remarks;
   report.auditHistory = report.auditHistory || [];
   report.auditHistory.push({
     date: formatDateTime(new Date()),
     user: `${(principalUser && principalUser.name) || report.principalName || 'מנהל/ת'} (מנהל/ת)`,
     action: 'אישור וחתימה דיגיטלית של מנהל/ת בי"ס' + (remarks ? `: "${remarks}"` : '')
   });

   this.saveReportLocally(report);

   if (typeof fetch !== 'undefined') {
     try {
       const res = await fetch('/api/reports/' + encodeURIComponent(report.id), {
         method: 'PUT',
         headers: { 'Content-Type': 'application/json' },
         body: JSON.stringify(report)
       });
       if (res.ok) {
         const data = await res.json();
         if (data && data.report) {
           this.saveReportLocally(data.report);
           return data.report;
         }
       }
     } catch (err) {
       console.warn('Firestore write warning:', err);
     }
   }
   return report;
 },

 principalReject(reportId, principalUser, remarks) {
 const report = this.getReportById(reportId);
 if (!report) throw new Error('דוח לא נמצא');

 report.status = 'returned';
 report.returnedByRole = 'principal';
 report.principalRemarks = remarks;
 report.signatureId = null; // Reset signature on return per PRD!
 report.auditHistory = report.auditHistory || [];
 report.auditHistory.push({
 date: formatDateTime(new Date()),
 user: `${(principalUser && principalUser.name) || report.principalName || 'מנהל/ת'} (מנהל/ת)`,
 action: `החזרה למורה לתיקון: "${remarks}"`
 });

 return this.saveReport(report);
 },

 async principalRejectAsync(reportId, principalUser, remarks) {
   let report = this.getReportById(reportId);
   if (!report) {
     report = await this.fetchReportById(reportId);
   }
   if (!report) throw new Error('דוח לא נמצא');

   report.status = 'returned';
   report.returnedByRole = 'principal';
   report.updatedAt = new Date().toISOString();
   report.principalRemarks = remarks;
   report.signatureId = null;
   report.auditHistory = report.auditHistory || [];
   report.auditHistory.push({
     date: formatDateTime(new Date()),
     user: `${(principalUser && principalUser.name) || report.principalName || 'מנהל/ת'} (מנהל/ת)`,
     action: `החזרה למורה לתיקון: "${remarks}"`
   });

   this.saveReportLocally(report);

   if (typeof fetch !== 'undefined') {
     try {
       const res = await fetch('/api/reports/' + encodeURIComponent(report.id), {
         method: 'PUT',
         headers: { 'Content-Type': 'application/json' },
         body: JSON.stringify(report)
       });
       if (res.ok) {
         const data = await res.json();
         if (data && data.report) {
           this.saveReportLocally(data.report);
           return data.report;
         }
       }
     } catch (err) {
       console.warn('Firestore write warning:', err);
     }
   }
   return report;
 },

  normalizeDistrict(district) {
    return stripInvisibleChars(String(district || '')).replace(/^מחוז\s+/, '').trim();
  },

  getUserDistrict(user, allUsers = null) {
    if (!user) return 'מרכז';
    if (user.role === 'teacher' && (user.supervisorId || user.supervisorName)) {
      const users = allUsers || this.getUsers();
      const supId = stripInvisibleChars(String(user.supervisorId || ''));
      const supName = stripInvisibleChars(String(user.supervisorName || ''));
      const sup = users.find(s => s && s.role === 'supervisor' && (
        (supId && (stripInvisibleChars(String(s.id || '')) === supId || stripInvisibleChars(String(s.username || '')) === supId || stripInvisibleChars(String(s.id_number || '')) === supId)) ||
        (supName && (stripInvisibleChars(String(s.name || '')) === supName || stripInvisibleChars(String(s.full_name || '')) === supName))
      ));
      if (sup && sup.district) {
        const supDist = this.normalizeDistrict(sup.district);
        if (supDist && supDist !== 'ארצי') {
          return supDist;
        }
      }
    }
    return this.normalizeDistrict(user.district || 'מרכז') || 'מרכז';
  },

  getReportDistrict(report) {
    if (!report) return 'מרכז';
    const users = this.getUsers();
    const teacher = report.teacherId ? this.getUserById(report.teacherId) : null;
    if (teacher) {
      return this.getUserDistrict(teacher, users);
    }
    if (report.supervisorId || report.supervisorName) {
      const supId = stripInvisibleChars(String(report.supervisorId || ''));
      const supName = stripInvisibleChars(String(report.supervisorName || ''));
      const sup = users.find(s => s && s.role === 'supervisor' && (
        (supId && (stripInvisibleChars(String(s.id || '')) === supId || stripInvisibleChars(String(s.username || '')) === supId)) ||
        (supName && (stripInvisibleChars(String(s.name || '')) === supName || stripInvisibleChars(String(s.full_name || '')) === supName))
      ));
      if (sup && sup.district) {
        const supDist = this.normalizeDistrict(sup.district);
        if (supDist && supDist !== 'ארצי') return supDist;
      }
    }
    return this.normalizeDistrict(report.district || 'מרכז') || 'מרכז';
  },

  getAdminByDistrict(district) {
    const target = this.normalizeDistrict(district);
    if (!target) return null;
    const users = this.getUsers();
    const admins = users.filter(u => u.role === 'admin');
    return admins.find(a => this.normalizeDistrict(a.district) === target) || null;
  },

  getReportStatusInfo(report) {
    if (!report) return { label: '', badgeClass: 'badge-draft' };
    const base = REPORT_STATUSES[report.status] || { label: report.status, badgeClass: 'badge-draft' };
    if (report.status === 'pending_admin' || report.status === 'supervisor_edited') {
      const dist = this.getReportDistrict(report);
      const adminUser = this.getAdminByDistrict(dist);
      const adminDisplayName = report.assignedAdminName || (adminUser && (adminUser.name || adminUser.full_name)) || '';
      const shortName = adminDisplayName ? String(adminDisplayName).split(/\s*[-–]\s*/)[0].trim() : '';
      if (report.status === 'pending_admin') {
        const suffix = shortName ? ` (${shortName} - מחוז ${dist})` : (dist ? ` (מחוז ${dist})` : '');
        return {
          label: `ממתין לאישור ממונה${suffix}`,
          badgeClass: base.badgeClass
        };
      } else {
        const suffix = shortName ? ` (${shortName} - מחוז ${dist})` : (dist ? ` (מחוז ${dist})` : '');
        return {
          label: `עודכן ע"י מנחה – ממתין לממונה${suffix}`,
          badgeClass: base.badgeClass
        };
      }
    }
    return base;
  },

  saveSupervisorEdits(reportId, supervisorUser, editedDays, remarks = undefined) {
    const report = this.getReportById(reportId);
    if (!report) throw new Error('דוח לא נמצא');
    if (isReportAdminApproved(report)) {
      throw new Error('לא ניתן לערוך דוח שכבר אושר על ידי הממונה. הדוח פתוח לצפייה בלבד.');
    }

    if (Array.isArray(editedDays)) {
      report.daysData = JSON.parse(JSON.stringify(editedDays));
    }
    if (remarks !== undefined) {
      report.supervisorRemarks = remarks;
    }

    return this.saveReport(report);
  },

  supervisorApprove(reportId, supervisorUser, remarks = '', editedDays = null) {
    const report = this.getReportById(reportId);
    if (!report) throw new Error('דוח לא נמצא');
    if (String(report.status || '').toLowerCase() === 'draft') {
      throw new Error('לא ניתן לאשר דוח שנמצא במצב טיוטה. הדוח חייב להישלח על ידי המורה תחילה.');
    }
    if (isReportAdminApproved(report)) {
      throw new Error('לא ניתן לערוך או לאשר דוח שכבר אושר על ידי הממונה. הדוח פתוח לצפייה בלבד.');
    }

    let hasEdits = false;
    let hasOvertimeEdits = false;
    let hasDescriptionEdits = false;
    if (editedDays && Array.isArray(editedDays)) {
      report.daysData = editedDays;
      hasOvertimeEdits = editedDays.some(d => d.supervisorEditedOvertime !== undefined ? Boolean(d.supervisorEditedOvertime) : (Boolean(d.supervisorEdited) && !d.supervisorEditedDescription));
      hasDescriptionEdits = editedDays.some(d => Boolean(d.supervisorEditedDescription));
      hasEdits = hasOvertimeEdits || hasDescriptionEdits || editedDays.some(d => d.supervisorEdited);
    }

    const teacher = report.teacherId ? this.getUserById(report.teacherId) : null;
    const targetDistrict = teacher
      ? this.getUserDistrict(teacher)
      : (this.normalizeDistrict(report.district || (supervisorUser && supervisorUser.district) || 'מרכז') || 'מרכז');
    report.district = targetDistrict;

    const districtAdmin = this.getAdminByDistrict(targetDistrict);
    if (districtAdmin) {
      report.assignedAdminId = districtAdmin.id;
      report.assignedAdminName = districtAdmin.name || districtAdmin.full_name || '';
    } else {
      report.assignedAdminId = null;
      report.assignedAdminName = '';
    }

    const adminShortName = districtAdmin
      ? String(districtAdmin.name || districtAdmin.full_name || '').split(/\s*[-–]\s*/)[0].trim()
      : '';
    const adminTargetDesc = `ממונה מחוז ${targetDistrict}${adminShortName ? ' (' + adminShortName + ')' : ''}`;

    let editActionLabel = 'עריכת שעות ישירה';
    if (hasOvertimeEdits && hasDescriptionEdits) {
      editActionLabel = 'עריכה ישירה של שעות ותיאור פעילות';
    } else if (hasDescriptionEdits && !hasOvertimeEdits) {
      editActionLabel = 'עריכת תיאור פעילות ישירה';
    }

    report.status = hasEdits ? 'supervisor_edited' : 'pending_admin';
    report.supervisorApprovedAt = new Date().toISOString();
    report.supervisorRemarks = remarks;
    report.auditHistory = report.auditHistory || [];
    report.auditHistory.push({
      date: formatDateTime(new Date()),
      user: `${(supervisorUser && supervisorUser.name) || 'מנחה'} (מנחה מחוזי)`,
      action: hasEdits
        ? `אישור עם ${editActionLabel} והעברה ל${adminTargetDesc}: "${remarks || 'בוצעו תיקונים'}"`
        : `אישור מנחה והעברה ל${adminTargetDesc}` + (remarks ? `: "${remarks}"` : '')
    });

    return this.saveReport(report);
  },

  supervisorReturnToTeacher(reportId, supervisorUser, remarks) {
    const report = this.getReportById(reportId);
    if (!report) throw new Error('דוח לא נמצא');
    if (isReportAdminApproved(report)) {
      throw new Error('לא ניתן להחזיר לתיקון דוח שכבר אושר על ידי הממונה. הדוח פתוח לצפייה בלבד.');
    }

    report.status = 'returned';
    report.returnedByRole = 'supervisor';
    report.supervisorRemarks = remarks;
    report.signatureId = null; // Reset signatures
    report.auditHistory = report.auditHistory || [];
    report.auditHistory.push({
      date: formatDateTime(new Date()),
      user: `${(supervisorUser && supervisorUser.name) || 'מנחה'} (מנחה מחוזי)`,
      action: `החזרת הדוח לתיקון המורה: "${remarks}"`
    });

    return this.saveReport(report);
  },

  adminFinalApprove(reportId, adminUser) {
    const report = this.getReportById(reportId);
    if (!report) throw new Error('דוח לא נמצא');
    if (String(report.status || '').toLowerCase() === 'draft') {
      throw new Error('לא ניתן לאשר דוח שנמצא במצב טיוטה. הדוח חייב להישלח על ידי המורה תחילה.');
    }

    const randomSigNum = Math.floor(100000 + Math.random() * 900000);
    const sigId = `SIG-${report.year}-${String(report.month).padStart(2, '0')}-${randomSigNum}`;
    const rsaHash = `RSA-2048: SHA256:${generateMockHash(report)}`;

    const targetDistrict = this.normalizeDistrict((adminUser && adminUser.district) || report.district || 'מרכז') || 'מרכז';
    const districtAdmin = adminUser || this.getAdminByDistrict(targetDistrict);
    const adminName = (districtAdmin && (districtAdmin.name || districtAdmin.full_name)) || `ממונה מחוז ${targetDistrict}`;

    report.status = 'approved_paid';
    report.adminApprovedAt = new Date().toISOString();
    report.signatureId = sigId;
    report.rsaFingerprint = rsaHash;
    report.auditHistory = report.auditHistory || [];
    report.auditHistory.push({
      date: formatDateTime(new Date()),
      user: `${adminName} (ממונה מחוז ${targetDistrict})`,
      action: `אישור סופי לתשלום והנפקת חתימה דיגיטלית מאובטחת (${sigId})`
    });

    return this.saveReport(report);
  },

  adminBulkFinalApprove(reportIds, adminUser) {
    if (!Array.isArray(reportIds) || reportIds.length === 0) {
      return { approved: [], skipped: [], errors: [] };
    }

    const uniqueIds = Array.from(new Set(reportIds.map(id => String(id || '').trim()).filter(Boolean)));
    const approved = [];
    const skipped = [];
    const errors = [];

    uniqueIds.forEach(reportId => {
      const report = this.getReportById(reportId);
      if (!report) {
        skipped.push({ id: reportId, reason: 'דוח לא נמצא' });
        return;
      }
      if (report.status === 'approved_paid' || !!report.signatureId) {
        skipped.push({ id: reportId, reason: 'הדוח כבר אושר ונחתם לתשלום' });
        return;
      }
      if (String(report.status || '').toLowerCase() === 'draft') {
        skipped.push({ id: reportId, reason: 'לא ניתן לאשר דוח במצב טיוטה' });
        return;
      }

      try {
        const saved = this.adminFinalApprove(reportId, adminUser);
        approved.push(saved);
      } catch (err) {
        errors.push({ id: reportId, reason: err.message || 'שגיאה באישור הדוח' });
      }
    });

    return { approved, skipped, errors };
  },

  adminReturnForEdits(reportId, adminUser, targetRole, remarks) {
    const report = this.getReportById(reportId);
    if (!report) throw new Error('דוח לא נמצא');

    const targetDistrict = this.normalizeDistrict((adminUser && adminUser.district) || report.district || 'מרכז') || 'מרכז';
    const districtAdmin = adminUser || this.getAdminByDistrict(targetDistrict);
    const adminName = (districtAdmin && (districtAdmin.name || districtAdmin.full_name)) || `ממונה מחוז ${targetDistrict}`;

    report.status = targetRole === 'supervisor' ? 'pending_supervisor' : 'returned';
    report.returnedByRole = targetRole === 'supervisor' ? null : 'admin';
    report.adminRemarks = remarks;
    report.signatureId = null;
    report.auditHistory = report.auditHistory || [];
    report.auditHistory.push({
      date: formatDateTime(new Date()),
      user: `${adminName} (ממונה מחוז ${targetDistrict})`,
      action: `החזרה ל${targetRole === 'supervisor' ? 'מנחה' : 'מורה'}: "${remarks}"`
    });

    return this.saveReport(report);
  },

  saveUsers(users) {
    safeSetLocalStorage(STORAGE_KEYS.USERS, JSON.stringify(users));
  },

  getSupervisors(district = null) {
    const users = this.getUsers();
    const supervisors = users.filter(u => u.role === 'supervisor');
    const cleanDist = this.normalizeDistrict(district);
    if (cleanDist && cleanDist !== 'ארצי') {
      return supervisors.filter(u => this.getUserDistrict(u, users) === cleanDist);
    }
    return supervisors;
  },

  getAdminUsers(district = null) {
    const users = this.getUsers();
    const roster = users.filter(u => u.role === 'teacher' || u.role === 'supervisor');
    const cleanDist = this.normalizeDistrict(district);
    if (cleanDist && cleanDist !== 'ארצי') {
      return roster.filter(u => this.getUserDistrict(u, users) === cleanDist);
    }
    return roster;
  },

  adminCreateTeacher({ firstName, lastName, supervisorId, username, password, phone, schoolName, schoolCode, district }) {
    const users = this.getUsers();
    const cleanUsername = String(username).trim();
    const cleanPassword = String(password).trim();
    const cleanPhone = phone !== undefined && phone !== null ? String(phone).trim() : '';
    const fullName = `${firstName.trim()} ${lastName.trim()}`;

    if (users.some(u => String(u.id) === cleanUsername)) {
      throw new Error('משתמש עם שם משתמש זה כבר קיים במערכת');
    }

    const supervisor = users.find(u => String(u.id) === String(supervisorId) || (u.id_number && String(u.id_number) === String(supervisorId))) || { name: 'אברהם מנחה' };
    const resolvedDistrict = this.normalizeDistrict(district || (supervisor && supervisor.district) || 'מרכז') || 'מרכז';

    const newTeacher = {
      id: cleanUsername,
      username: cleanUsername,
      password: cleanPassword,
      phone: cleanPhone,
      name: fullName,
      full_name: fullName,
      role: 'teacher',
      email: `${cleanUsername}@education.gov.il`,
      schoolName: schoolName ? schoolName.trim() : `תיכון מחוזי ${resolvedDistrict}`,
      schoolCode: schoolCode ? schoolCode.trim() : '123456',
      district: resolvedDistrict,
      municipality: resolvedDistrict,
      supervisorName: supervisor.name,
      supervisorId: supervisorId,
      principalName: 'שרה כהן',
      principalEmail: 'principal@school.gov.il',
      jobScope: 100,
      consentSigned: true,
      weeklySchedule: { 0: 6, 1: 6, 2: 8, 3: 6, 4: 8, 5: 0 },
      fieldDays: [2, 4]
    };

    users.push(newTeacher);
    this.saveUsers(users);

    if (typeof fetch !== 'undefined') {
      fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newTeacher)
      }).catch(err => console.warn('Firestore teacher save warning:', err));
    }

    return newTeacher;
  },

  adminCreateSupervisor({ firstName, lastName, username, password, phone, district = 'מרכז' }) {
    const users = this.getUsers();
    const cleanUsername = String(username).trim();
    const cleanPassword = String(password).trim();
    const cleanPhone = phone !== undefined && phone !== null ? String(phone).trim() : '';
    const fullName = `${firstName.trim()} ${lastName.trim()}`;

    if (users.some(u => String(u.id) === cleanUsername || String(u.username) === cleanUsername)) {
      throw new Error('משתמש עם שם משתמש זה כבר קיים במערכת');
    }

    const resolvedDistrict = this.normalizeDistrict(district || 'מרכז') || 'מרכז';

    const newSupervisor = {
      id: cleanUsername,
      username: cleanUsername,
      password: cleanPassword,
      phone: cleanPhone,
      name: fullName,
      full_name: fullName,
      role: 'supervisor',
      email: `${cleanUsername}@education.gov.il`,
      district: resolvedDistrict
    };

    users.push(newSupervisor);
    this.saveUsers(users);

    if (typeof fetch !== 'undefined') {
      fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newSupervisor)
      }).catch(err => console.warn('Firestore supervisor save warning:', err));
    }

    return newSupervisor;
  },

  siteAdminCreateAdmin({ firstName, lastName, username, password, phone, district = 'מרכז', email }) {
    const users = this.getUsers();
    const cleanUsername = String(username).trim();
    const cleanPassword = String(password).trim();
    const cleanPhone = phone !== undefined && phone !== null ? String(phone).trim() : '';
    const fullName = `${firstName.trim()} ${lastName.trim()}`;

    if (users.some(u => u.id === cleanUsername || u.username === cleanUsername)) {
      throw new Error('משתמש עם שם משתמש זה כבר קיים במערכת');
    }

    const newAdmin = {
      id: cleanUsername,
      username: cleanUsername,
      password: cleanPassword,
      phone: cleanPhone,
      name: fullName,
      full_name: fullName,
      role: 'admin',
      email: email ? email.trim() : `${cleanUsername}@education.gov.il`,
      district: district || 'מרכז'
    };

    users.push(newAdmin);
    this.saveUsers(users);

    if (typeof fetch !== 'undefined') {
      fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newAdmin)
      }).catch(err => console.warn('Firestore admin save warning:', err));
    }

    return newAdmin;
  },

  siteAdminCreateSupervisor({ firstName, lastName, username, password, phone, district = 'מרכז', email }) {
    return this.adminCreateSupervisor({ firstName, lastName, username, password, phone, district, email });
  },

  siteAdminCreateTeacher({ firstName, lastName, supervisorId, username, password, phone, schoolName, schoolCode, district = 'מרכז', municipality, email }) {
    const users = this.getUsers();
    const cleanUsername = String(username).trim();
    const cleanPassword = String(password).trim();
    const cleanPhone = phone !== undefined && phone !== null ? String(phone).trim() : '';
    const fullName = `${firstName.trim()} ${lastName.trim()}`;

    if (users.some(u => u.id === cleanUsername || u.username === cleanUsername)) {
      throw new Error('משתמש עם שם משתמש זה כבר קיים במערכת');
    }

    const supervisor = users.find(u => u.id === supervisorId || u.username === supervisorId) || { name: 'אברהם מנחה' };

    const newTeacher = {
      id: cleanUsername,
      username: cleanUsername,
      password: cleanPassword,
      phone: cleanPhone,
      name: fullName,
      full_name: fullName,
      role: 'teacher',
      email: email ? email.trim() : `${cleanUsername}@education.gov.il`,
      schoolName: schoolName ? schoolName.trim() : 'תיכון מחוזי',
      schoolCode: schoolCode ? schoolCode.trim() : '123456',
      district: district || 'מרכז',
      municipality: municipality ? municipality.trim() : (district || 'מרכז'),
      supervisorName: supervisor.name,
      supervisorId: supervisorId,
      principalName: 'מנהל/ת מוסד',
      principalEmail: 'principal@school.gov.il',
      jobScope: 100,
      consentSigned: true,
      weeklySchedule: { 0: 6, 1: 6, 2: 8, 3: 6, 4: 8, 5: 0 },
      fieldDays: [2, 4]
    };

    users.push(newTeacher);
    this.saveUsers(users);

    if (typeof fetch !== 'undefined') {
      fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newTeacher)
      }).catch(err => console.warn('Firestore teacher save warning:', err));
    }

    return newTeacher;
  },

  importTeachersBatch(teachersList, performedByUser = null) {
    initStorage();
    const users = this.getUsers();
    const supervisors = this.getSupervisors();

    const results = {
      added: [],
      skipped: [],
      errors: []
    };

    if (!Array.isArray(teachersList) || teachersList.length === 0) {
      return results;
    }

    const stripBidi = (s) => String(s || '').replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '').trim();

    teachersList.forEach((t, index) => {
      const cleanUsername = stripBidi(t.username);
      const cleanPassword = stripBidi(t.password);
      const cleanPhone = stripBidi(t.phone);
      const firstName = stripBidi(t.firstName);
      const lastName = stripBidi(t.lastName);
      const fullName = `${firstName} ${lastName}`.trim() || cleanUsername;
      const rawSupervisor = stripBidi(t.supervisor || t.supervisorName || t.supervisorId || '');

      if (!cleanUsername || !cleanPassword || !firstName) {
        results.errors.push({
          row: index + 1,
          username: cleanUsername,
          name: fullName,
          reason: 'חסרים שדות חובה (שם פרטי, שם משתמש או סיסמה)'
        });
        return;
      }

      if (users.some(u => String(u.id) === cleanUsername || (u.id_number && String(u.id_number) === cleanUsername))) {
        results.skipped.push({
          row: index + 1,
          username: cleanUsername,
          name: fullName,
          reason: 'שם משתמש כבר קיים במערכת'
        });
        return;
      }

      // Match supervisor
      let matchedSup = null;
      if (rawSupervisor) {
        matchedSup = supervisors.find(s => 
          String(s.id) === rawSupervisor ||
          s.name === rawSupervisor ||
          s.name.includes(rawSupervisor) ||
          rawSupervisor.includes(s.name) ||
          (s.full_name && (s.full_name === rawSupervisor || s.full_name.includes(rawSupervisor)))
        );
      }
      if (!matchedSup && supervisors.length > 0) {
        matchedSup = supervisors[0];
      }
      const supervisorId = matchedSup ? matchedSup.id : '011111111';
      const supervisorName = matchedSup ? (matchedSup.name || matchedSup.full_name) : (rawSupervisor || 'אברהם מנחה');
      const district = matchedSup && matchedSup.district ? matchedSup.district : (t.district || 'מרכז');

      const newTeacher = {
        id: cleanUsername,
        username: cleanUsername,
        password: cleanPassword,
        phone: cleanPhone,
        name: fullName,
        full_name: fullName,
        role: 'teacher',
        email: t.email ? t.email.trim() : `${cleanUsername}@education.gov.il`,
        schoolName: t.schoolName ? t.schoolName.trim() : 'תיכון מחוזי',
        schoolCode: t.schoolCode ? t.schoolCode.trim() : '123456',
        district: district,
        municipality: t.municipality ? t.municipality.trim() : district,
        supervisorName: supervisorName,
        supervisorId: supervisorId,
        principalName: 'מנהל/ת מוסד',
        principalEmail: 'principal@school.gov.il',
        jobScope: 100,
        consentSigned: true,
        weeklySchedule: { 0: 6, 1: 6, 2: 8, 3: 6, 4: 8, 5: 0 },
        fieldDays: [2, 4]
      };

      users.push(newTeacher);
      results.added.push(newTeacher);
    });

    if (results.added.length > 0) {
      this.saveUsers(users);

      if (typeof fetch !== 'undefined') {
        fetch('/api/users/batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ users: results.added })
        }).catch(err => console.warn('Firestore batch import warning:', err));
      }

      // Audit Log
      const audit = JSON.parse(localStorage.getItem(STORAGE_KEYS.AUDIT_LOGS) || '[]');
      audit.push({
        date: formatDateTime(new Date()),
        user: performedByUser ? `${performedByUser.name || performedByUser.id} (מנהל אתר)` : 'מנהל אתר',
        action: `ייבוא מרוכז מקובץ CSV: נקלטו ${results.added.length} מורים חדשים בהצלחה (דולגו ${results.skipped.length}, שגיאות ${results.errors.length})`
      });
      localStorage.setItem(STORAGE_KEYS.AUDIT_LOGS, JSON.stringify(audit));
    }

    return results;
  },

  deleteReport(reportId, performedByUser = null) {
    initStorage();
    const reports = JSON.parse(localStorage.getItem(STORAGE_KEYS.REPORTS) || '[]');
    const idx = reports.findIndex(r => r.id === reportId);
    if (idx < 0) {
      throw new Error('הדוח לא נמצא במערכת');
    }

    const reportToDelete = reports[idx];

    // Business Rule: Teacher can only delete reports that are in 'draft' status
    if (performedByUser && performedByUser.role === 'teacher') {
      if (reportToDelete.status !== 'draft') {
        throw new Error('מורה רשאי למחוק דוח אך ורק כאשר הוא במצב טיוטה.');
      }
      const teacherId = String(performedByUser.id || performedByUser.id_number || '').trim();
      const reportTeacherId = String(reportToDelete.teacherId || '').trim();
      if (teacherId && reportTeacherId && teacherId !== reportTeacherId) {
        throw new Error('אין הרשאה למחוק דוח של מורה אחר.');
      }
    }

    const deletedReport = reports.splice(idx, 1)[0];
    localStorage.setItem(STORAGE_KEYS.REPORTS, JSON.stringify(reports));

    if (typeof fetch !== 'undefined' && reportId) {
      if (!this._deletingReportIds) this._deletingReportIds = new Set();
      const delKey = String(reportId);
      this._deletingReportIds.add(delKey);
      const userRole = performedByUser && performedByUser.role ? performedByUser.role : '';
      fetch('/api/reports/' + encodeURIComponent(reportId) + (userRole ? `?role=${encodeURIComponent(userRole)}` : ''), {
        method: 'DELETE'
      })
        .catch(err => console.warn('Firestore delete report warning:', err))
        .finally(() => {
          if (this._deletingReportIds) this._deletingReportIds.delete(delKey);
        });
    }

    const roleName = performedByUser ? (performedByUser.role === 'teacher' ? 'מורה' : performedByUser.role === 'site_admin' ? 'מנהל אתר' : 'משתמש') : 'משתמש';
    const audit = JSON.parse(localStorage.getItem(STORAGE_KEYS.AUDIT_LOGS) || '[]');
    audit.push({
      date: formatDateTime(new Date()),
      user: performedByUser ? `${performedByUser.name || performedByUser.id} (${roleName})` : 'מערכת',
      action: `מחיקת ${deletedReport.status === 'draft' ? 'טיוטת ' : ''}דוח ${deletedReport.id} עבור חודש ${deletedReport.month}/${deletedReport.year}`
    });
    localStorage.setItem(STORAGE_KEYS.AUDIT_LOGS, JSON.stringify(audit));

    return true;
  },

  async deleteUser(userId, performedByUser = null) {
    initStorage();
    const cleanTarget = stripInvisibleChars(String(userId || ''));
    const users = JSON.parse(localStorage.getItem(STORAGE_KEYS.USERS) || '[]');
    const matchFn = (u) => {
      if (!u) return false;
      const uid = stripInvisibleChars(String(u.id || ''));
      const uname = stripInvisibleChars(String(u.username || ''));
      const idnum = stripInvisibleChars(String(u.id_number || ''));
      return uid === cleanTarget || uname === cleanTarget || idnum === cleanTarget;
    };

    const idx = users.findIndex(matchFn);
    if (idx < 0) {
      throw new Error('משתמש לא נמצא');
    }

    const deletedUser = users[idx];
    const remainingUsers = users.filter(u => !matchFn(u));
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(remainingUsers));

    const audit = JSON.parse(localStorage.getItem(STORAGE_KEYS.AUDIT_LOGS) || '[]');
    const roleLabels = { teacher: 'מורה', supervisor: 'מנחה', admin: 'ממונה', site_admin: 'מנהל אתר', principal: 'מנהל/ת' };
    const performerRole = performedByUser ? (roleLabels[performedByUser.role] || 'מנהל') : 'מנהל אתר';
    audit.push({
      date: formatDateTime(new Date()),
      user: performedByUser ? `${performedByUser.name || performedByUser.id} (${performerRole})` : 'מנהל אתר',
      action: `מחיקת משתמש ${deletedUser.name || deletedUser.full_name || cleanTarget} (${roleLabels[deletedUser.role] || deletedUser.role})`
    });
    localStorage.setItem(STORAGE_KEYS.AUDIT_LOGS, JSON.stringify(audit));

    if (typeof fetch !== 'undefined') {
      try {
        await fetch('/api/users/' + encodeURIComponent(cleanTarget), {
          method: 'DELETE'
        });
      } catch (err) {
        console.warn('Firestore delete user warning:', err);
      }
    }

    return true;
  },

  async updateUser(userId, updateData, performedByUser = null) {
    initStorage();
    const cleanTarget = stripInvisibleChars(String(userId || ''));
    const users = this.getUsers();
    const matchFn = (u) => {
      if (!u) return false;
      const uid = stripInvisibleChars(String(u.id || ''));
      const uname = stripInvisibleChars(String(u.username || ''));
      const idnum = stripInvisibleChars(String(u.id_number || ''));
      return uid === cleanTarget || uname === cleanTarget || idnum === cleanTarget;
    };

    const userIndex = users.findIndex(matchFn);
    if (userIndex < 0) {
      throw new Error('משתמש לא נמצא במערכת');
    }

    const current = users[userIndex];
    const oldId = stripInvisibleChars(String(current.id || cleanTarget));

    // Handle name
    let newFullName = current.name || current.full_name || '';
    if (updateData.firstName !== undefined || updateData.lastName !== undefined) {
      const fName = (updateData.firstName || '').trim();
      const lName = (updateData.lastName || '').trim();
      newFullName = `${fName} ${lName}`.trim() || newFullName;
    } else if (updateData.name) {
      newFullName = updateData.name.trim();
    }

    // Handle username/id change if requested
    let newId = oldId;
    if (updateData.username && stripInvisibleChars(updateData.username) !== oldId) {
      const cleanUsername = stripInvisibleChars(updateData.username);
      if (users.some((u, idx) => idx !== userIndex && (stripInvisibleChars(String(u.id)) === cleanUsername || stripInvisibleChars(String(u.username || '')) === cleanUsername))) {
        throw new Error('שם משתמש זה כבר קיים במערכת');
      }
      newId = cleanUsername;
    }

    // Handle role change if requested
    const newRole = updateData.role || current.role || 'teacher';

    // Handle supervisor assignment
    let supervisorName = current.supervisorName;
    let supervisorId = current.supervisorId;
    let assignedSup = null;
    if (updateData.supervisorId !== undefined) {
      supervisorId = updateData.supervisorId;
      assignedSup = users.find(u => stripInvisibleChars(String(u.id)) === stripInvisibleChars(String(supervisorId)) || stripInvisibleChars(String(u.username || '')) === stripInvisibleChars(String(supervisorId)) || (u.name && u.name === supervisorId));
      supervisorName = assignedSup ? (assignedSup.name || assignedSup.full_name) : (updateData.supervisorName || current.supervisorName);
    }

    // Determine password and phone separately and independently
    let newPassword = current.password || current.phone || '';
    let passwordWasChanged = Boolean(current.passwordChanged);
    if (updateData.password !== undefined && updateData.password !== null && String(updateData.password).trim() !== '') {
      const candidatePass = stripInvisibleChars(String(updateData.password));
      if (candidatePass !== String(current.password || current.phone || '')) {
        passwordWasChanged = true;
      }
      newPassword = candidatePass;
    }

    let newPhone = current.phone || '';
    if (updateData.phone !== undefined && updateData.phone !== null) {
      newPhone = stripInvisibleChars(String(updateData.phone));
    }

    let resolvedDistrict = updateData.district !== undefined ? this.normalizeDistrict(updateData.district) : this.normalizeDistrict(current.district || 'מרכז');
    if (newRole === 'teacher' && assignedSup && assignedSup.district) {
      const supDist = this.normalizeDistrict(assignedSup.district);
      if (supDist && supDist !== 'ארצי') {
        resolvedDistrict = supDist;
      }
    }

    const nowIso = new Date().toISOString();
    const nextVersion = (Number(current.profileVersion) || 0) + 1;

    const updatedUser = {
      ...current,
      id: newId,
      id_number: newId,
      username: newId,
      role: newRole,
      name: newFullName,
      full_name: newFullName,
      password: newPassword,
      passwordChanged: passwordWasChanged,
      phone: newPhone,
      email: updateData.email !== undefined ? updateData.email.trim() : (current.email || ''),
      district: resolvedDistrict || 'מרכז',
      schoolName: updateData.schoolName !== undefined ? updateData.schoolName.trim() : current.schoolName,
      schoolCode: updateData.schoolCode !== undefined ? updateData.schoolCode.trim() : current.schoolCode,
      municipality: updateData.municipality !== undefined ? updateData.municipality.trim() : current.municipality,
      supervisorId: supervisorId,
      supervisorName: supervisorName,
      jobScope: updateData.jobScope !== undefined ? Number(updateData.jobScope) : (current.jobScope || 100),
      updatedAt: nowIso,
      profileVersion: nextVersion
    };

    users[userIndex] = updatedUser;

    // Cascade changes:
    // 1. If this was a supervisor and name, id, or district changed, update assigned teachers
    if (current.role === 'supervisor' || newRole === 'supervisor') {
      users.forEach(u => {
        if (u.supervisorId === oldId || u.supervisorName === current.name) {
          u.supervisorId = newId;
          u.supervisorName = newFullName;
          if (updatedUser.district) {
            u.district = updatedUser.district;
          }
        }
      });
    }

    this.saveUsers(users);

    // 2. If this was a teacher and name or school or id changed, cascade to existing reports
    const reports = JSON.parse(localStorage.getItem(STORAGE_KEYS.REPORTS) || '[]');
    let reportsUpdated = false;
    reports.forEach(r => {
      if (r.teacherId === oldId || r.userId === oldId) {
        r.teacherId = newId;
        r.userId = newId;
        if (newFullName) r.teacherName = newFullName;
        if (updatedUser.schoolName) r.schoolName = updatedUser.schoolName;
        if (updatedUser.schoolCode) r.schoolCode = updatedUser.schoolCode;
        if (updatedUser.district) r.district = updatedUser.district;
        reportsUpdated = true;
      }
    });
    if (reportsUpdated) {
      localStorage.setItem(STORAGE_KEYS.REPORTS, JSON.stringify(reports));
    }

    // 3. Update current user session if editing own profile
    try {
      if (typeof Auth !== 'undefined' && Auth.getCurrentUser) {
        const loggedInUser = Auth.getCurrentUser();
        if (loggedInUser && (loggedInUser.id === oldId || loggedInUser.id === newId)) {
          Auth.setCurrentUser(updatedUser);
        }
      }
    } catch (e) {}

    // 4. Audit Log
    const audit = JSON.parse(localStorage.getItem(STORAGE_KEYS.AUDIT_LOGS) || '[]');
    const roleLabels = { teacher: 'מורה', supervisor: 'מנחה', admin: 'ממונה', site_admin: 'מנהל אתר', principal: 'מנהל/ת' };
    const performerRole = performedByUser ? (roleLabels[performedByUser.role] || performedByUser.role) : 'מערכת';
    const performerName = performedByUser ? `${performedByUser.name || performedByUser.id} (${performerRole})` : 'מערכת';
    audit.push({
      date: formatDateTime(new Date()),
      user: performerName,
      action: `עדכון פרטי ${roleLabels[updatedUser.role] || 'משתמש'}: ${updatedUser.name} (${updatedUser.id})`
    });
    localStorage.setItem(STORAGE_KEYS.AUDIT_LOGS, JSON.stringify(audit));

    // 5. Persist to Cloud Firestore backend and await completion!
    if (typeof fetch !== 'undefined') {
      try {
        await fetch('/api/users/' + encodeURIComponent(oldId), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...updatedUser,
            oldId: oldId,
            newId: newId,
            username: newId
          })
        });
      } catch (err) {
        console.warn('Firestore user update warning:', err);
      }
    }

    return updatedUser;
  },

  async changeUserPassword(userId, newPassword, performedByUser = null) {
    initStorage();
    const cleanTarget = stripInvisibleChars(String(userId || ''));
    const cleanPassword = stripInvisibleChars(String(newPassword || ''));
    if (!cleanTarget) {
      throw new Error('לא נמצא מזהה משתמש');
    }
    if (!cleanPassword) {
      throw new Error('נא להזין סיסמה חדשה');
    }

    const users = this.getUsers();
    const matchFn = (u) => {
      if (!u) return false;
      const uid = stripInvisibleChars(String(u.id || ''));
      const uname = stripInvisibleChars(String(u.username || ''));
      const idnum = stripInvisibleChars(String(u.id_number || ''));
      return uid === cleanTarget || uname === cleanTarget || idnum === cleanTarget;
    };

    const userIndex = users.findIndex(matchFn);
    const activeUser = (typeof Auth !== 'undefined' && Auth.getCurrentUser) ? Auth.getCurrentUser() : null;
    const baseUser = userIndex >= 0 ? users[userIndex] : (performedByUser || activeUser || { id: cleanTarget, username: cleanTarget });
    const resolvedId = stripInvisibleChars(String(baseUser.username || baseUser.id || baseUser.id_number || cleanTarget));
    const nowIso = new Date().toISOString();
    const nextVersion = (Number(baseUser.profileVersion) || 0) + 1;

    const updatedUser = {
      ...baseUser,
      id: resolvedId,
      username: resolvedId,
      id_number: resolvedId,
      password: cleanPassword,
      passwordChanged: true,
      updatedAt: nowIso,
      profileVersion: nextVersion
    };

    if (userIndex >= 0) {
      users[userIndex] = updatedUser;
    } else {
      users.push(updatedUser);
    }

    // If changing password for seed admin 099999999 or רונן, keep both synchronized in local cache
    if (resolvedId === '099999999' || resolvedId === 'רונן') {
      const aliasId = resolvedId === '099999999' ? 'רונן' : '099999999';
      const aliasIdx = users.findIndex(u => u && (stripInvisibleChars(String(u.id || '')) === aliasId || stripInvisibleChars(String(u.username || '')) === aliasId));
      if (aliasIdx >= 0) {
        users[aliasIdx] = {
          ...users[aliasIdx],
          password: cleanPassword,
          passwordChanged: true,
          updatedAt: nowIso,
          profileVersion: (Number(users[aliasIdx].profileVersion) || 0) + 1
        };
      }
    }

    this.saveUsers(users);

    try {
      if (typeof Auth !== 'undefined' && Auth.getCurrentUser) {
        const loggedInUser = Auth.getCurrentUser();
        if (loggedInUser) {
          const loggedId = stripInvisibleChars(String(loggedInUser.username || loggedInUser.id || loggedInUser.id_number || ''));
          if (loggedId === cleanTarget || loggedId === resolvedId) {
            Auth.setCurrentUser({ ...loggedInUser, ...updatedUser });
          }
        }
      }
    } catch (e) {}

    // Audit Log
    const audit = JSON.parse(localStorage.getItem(STORAGE_KEYS.AUDIT_LOGS) || '[]');
    const roleLabels = { teacher: 'מורה', supervisor: 'מנחה מחוזי', admin: 'ממונה מחוזי', site_admin: 'מנהל אתר', principal: 'מנהל/ת' };
    const roleLabel = roleLabels[updatedUser.role] || 'משתמש';
    const actor = performedByUser || updatedUser;
    audit.push({
      date: formatDateTime(new Date()),
      user: `${actor.name || actor.full_name || actor.id} (${roleLabels[actor.role] || roleLabel})`,
      action: `שינוי סיסמת כניסה למערכת עבור ${updatedUser.name || updatedUser.full_name || resolvedId} (${roleLabel})`
    });
    safeSetLocalStorage(STORAGE_KEYS.AUDIT_LOGS, JSON.stringify(audit));

    let finalUser = updatedUser;
    if (typeof fetch !== 'undefined' && resolvedId) {
      if (this._savingUserIds) this._savingUserIds.add(resolvedId);
      try {
        let savedOnServer = false;
        try {
          const res = await fetch('/api/auth/change-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userId: resolvedId,
              username: resolvedId,
              newPassword: cleanPassword,
              userMeta: updatedUser
            })
          });
          if (res && res.ok) {
            const data = await res.json().catch(() => null);
            if (data && data.success) {
              savedOnServer = true;
              if (data.user) {
                finalUser = { ...updatedUser, ...data.user, password: cleanPassword, passwordChanged: true };
              }
            }
          }
        } catch (err) {
          console.warn('Change password endpoint warning:', err);
        }

        if (!savedOnServer) {
          const resPut = await fetch('/api/users/' + encodeURIComponent(resolvedId), {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updatedUser)
          }).catch(err => {
            console.warn('Firestore user password sync warning:', err);
            return null;
          });
          if (resPut && resPut.ok) {
            const putData = await resPut.json().catch(() => null);
            if (putData && putData.user) {
              finalUser = { ...updatedUser, ...putData.user, password: cleanPassword, passwordChanged: true };
            }
          }
        }

        const latestUsers = this.getUsers();
        const fId = stripInvisibleChars(String(finalUser.username || finalUser.id || resolvedId));
        const idxFinal = latestUsers.findIndex(u => u && (
          stripInvisibleChars(String(u.id || '')) === fId ||
          stripInvisibleChars(String(u.username || '')) === fId ||
          stripInvisibleChars(String(u.id || '')) === resolvedId
        ));
        if (idxFinal >= 0) {
          latestUsers[idxFinal] = { ...latestUsers[idxFinal], ...finalUser };
        } else {
          latestUsers.push(finalUser);
        }
        this.saveUsers(latestUsers);

        try {
          if (typeof Auth !== 'undefined' && Auth.getCurrentUser) {
            const cur = Auth.getCurrentUser();
            if (cur) {
              const curId = stripInvisibleChars(String(cur.username || cur.id || cur.id_number || ''));
              if (curId === cleanTarget || curId === resolvedId || curId === fId) {
                Auth.setCurrentUser({ ...cur, ...finalUser });
              }
            }
          }
        } catch (e2) {}
      } finally {
        if (this._savingUserIds) this._savingUserIds.delete(resolvedId);
      }
    }

    return finalUser;
  },

  getAdmins() {
    const users = this.getUsers();
    return users.filter(u => u.role === 'admin');
  },

  getAllDistricts() {
    return ['מרכז', 'צפון', 'דרום', 'ירושלים', 'תל אביב', 'חיפה', 'התיישבותי', 'חרדי', 'ארצי'];
  },

  exportReportToPDF(report) {
    return exportReportToPDF(report);
  },

  isReportSupervisorApproved(report) {
    return isReportSupervisorApproved(report);
  },

  isReportAdminApproved(report) {
    return isReportAdminApproved(report);
  },

  isReturnedBySupervisor(report) {
    return isReturnedBySupervisor(report);
  }
};

// ==========================================================================
// 5. Toast Notification System
// ==========================================================================
function showToast(message, type = 'info', title = '') {
 let container = document.querySelector('.toast-container');
 if (!container) {
 container = document.createElement('div');
 container.className = 'toast-container';
 document.body.appendChild(container);
 }

 const toast = document.createElement('div');
 toast.className = `toast toast-${type}`;

 const iconMap = {
 success: '',
 error: '',
 warning: '',
 info: 'ℹ'
 };

 const defaultTitles = {
 success: 'פעולה בוצעה בהצלחה',
 error: 'שגיאה',
 warning: 'לתשומת לבך',
 info: 'הודעת מערכת'
 };

 toast.innerHTML = `
 <div class="toast-icon">${iconMap[type] || 'ℹ'}</div>
 <div class="toast-content">
 <div class="toast-title">${title || defaultTitles[type]}</div>
 <div class="toast-message">${message}</div>
 </div>
 `;

 container.appendChild(toast);

 setTimeout(() => {
 toast.style.opacity = '0';
 toast.style.transform = 'translateX(-30px)';
 setTimeout(() => {
 if (toast.parentNode) toast.parentNode.removeChild(toast);
 }, 200);
 }, 4000);
}

// ==========================================================================
// 6. Modal Helpers
// ==========================================================================
function openModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.add('show');
    modal.style.display = 'flex';
    modal.style.opacity = '1';
    modal.style.visibility = 'visible';
    modal.style.pointerEvents = 'auto';
    document.body.style.overflow = 'hidden';
  } else {
    console.error('Modal not found with id:', modalId);
  }
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.remove('show');
    modal.style.display = 'none';
    modal.style.opacity = '0';
    modal.style.visibility = 'hidden';
    modal.style.pointerEvents = 'none';
    document.body.style.overflow = '';
  }
}

// Global modal backdrop and ESC key dismiss
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const openModals = document.querySelectorAll('.modal-backdrop.show, .modal-backdrop[style*="display: flex"]');
      openModals.forEach(m => {
        m.classList.remove('show');
        m.style.display = 'none';
        m.style.opacity = '0';
        m.style.visibility = 'hidden';
        m.style.pointerEvents = 'none';
      });
      document.body.style.overflow = '';
    }
  });

  document.addEventListener('click', (e) => {
    if (e.target.classList.contains('modal-backdrop')) {
      e.target.classList.remove('show');
      e.target.style.display = 'none';
      e.target.style.opacity = '0';
      e.target.style.visibility = 'hidden';
      e.target.style.pointerEvents = 'none';
      document.body.style.overflow = '';
    }
  });
}

/**
 * 6.1 Teacher Profile & Weekly Schedule Floating Modal (חלון צף לפרופיל מורה ומערכת שעות)
 * Automatically mounted when clicking any teacher name across Supervisor, Admin, and Site-Admin views.
 */
function ensureTeacherProfileModalDOM() {
  if (typeof document === 'undefined') return;
  if (document.getElementById('modal-teacher-profile-view')) return;

  const modalHtml = `
  <div class="modal-backdrop" id="modal-teacher-profile-view" style="z-index: 10050;">
    <div class="modal-container modal-lg" style="max-width: 860px; max-height: 90vh;">
      <div class="modal-header" style="background: linear-gradient(135deg, #0c3058 0%, #1a4a82 100%); color: #ffffff; padding: 16px 20px;">
        <div style="display:flex; align-items:center; gap:12px;">
          <div style="width:42px; height:42px; border-radius:50%; background:rgba(255,255,255,0.15); display:flex; align-items:center; justify-content:center; font-size:1.4rem;">
            👤
          </div>
          <div>
            <h3 id="tp-modal-name" class="modal-title" style="color:#ffffff; font-size:1.25rem; margin-bottom:2px; font-weight:700;">
              ישראל ישראלי
            </h3>
            <div id="tp-modal-subtitle" style="font-size:0.8125rem; color:#cfe2ff; font-weight:500;">
              מורה של"ח וידיעת הארץ | ת.ז. / שם משתמש: 012345678
            </div>
          </div>
        </div>
        <button type="button" class="modal-close-btn" style="color:#ffffff; font-size:1.6rem;" onclick="closeTeacherProfileModal()" aria-label="סגור">&times;</button>
      </div>

      <div class="modal-body" style="padding: 20px; background-color: var(--surface, #f5f8fa); overflow-y: auto;">
        <!-- Info Cards Grid -->
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 14px; margin-bottom: 18px;">
          
          <!-- Card 1: School & Role Details -->
          <div class="card" style="margin:0; box-shadow:0 1px 3px rgba(0,0,0,0.06); border:1px solid var(--outline, #dee2e6); background:#ffffff;">
            <div class="card-header" style="padding:10px 14px; background:#f8fafc; border-bottom:1px solid #edf2f7;">
              <strong style="color:#0c3058; font-size:0.9rem;">🏫 פרטי מוסד ותפקיד</strong>
            </div>
            <div class="card-body" style="padding:12px 14px; display:flex; flex-direction:column; gap:8px; font-size:0.875rem;">
              <div style="display:flex; justify-content:space-between; border-bottom:1px dashed #eee; padding-bottom:4px;">
                <span class="text-muted">מוסד חינוכי:</span>
                <span style="font-weight:600; text-align:left;"><span id="tp-school-name">—</span> <span id="tp-school-code" class="text-muted" style="font-size:0.75rem;"></span></span>
              </div>
              <div style="display:flex; justify-content:space-between; border-bottom:1px dashed #eee; padding-bottom:4px;">
                <span class="text-muted">מחוז ורשות:</span>
                <span style="font-weight:600;"><span id="tp-district">—</span> | <span id="tp-municipality">—</span></span>
              </div>
              <div style="display:flex; justify-content:space-between; border-bottom:1px dashed #eee; padding-bottom:4px;">
                <span class="text-muted">היקף משרה:</span>
                <span id="tp-job-scope" class="badge badge-success" style="font-size:0.8125rem;">100% משרה</span>
              </div>
              <div style="display:flex; justify-content:space-between;">
                <span class="text-muted">מנחה מחוזי:</span>
                <span id="tp-supervisor-name" style="font-weight:600; color:#0c3058;">—</span>
              </div>
            </div>
          </div>

          <!-- Card 2: Contact & Principal Details -->
          <div class="card" style="margin:0; box-shadow:0 1px 3px rgba(0,0,0,0.06); border:1px solid var(--outline, #dee2e6); background:#ffffff;">
            <div class="card-header" style="padding:10px 14px; background:#f8fafc; border-bottom:1px solid #edf2f7;">
              <strong style="color:#0c3058; font-size:0.9rem;">📞 פרטי התחברות, קשר ומנהל/ת</strong>
            </div>
            <div class="card-body" style="padding:12px 14px; display:flex; flex-direction:column; gap:8px; font-size:0.875rem;">
              <div style="display:flex; justify-content:space-between; border-bottom:1px dashed #eee; padding-bottom:4px;">
                <span class="text-muted">שם משתמש:</span>
                <span id="tp-username" style="font-family:monospace; font-weight:700; background:#e8f4fd; color:#0c3058; padding:2px 8px; border-radius:4px;">—</span>
              </div>
              <div style="display:flex; justify-content:space-between; border-bottom:1px dashed #eee; padding-bottom:4px;">
                <span class="text-muted">סיסמה:</span>
                <span id="tp-password" style="font-family:monospace; font-weight:700; background:#fef3c7; color:#92400e; padding:2px 8px; border-radius:4px; border:1px solid #fde68a;">—</span>
              </div>
              <div style="display:flex; justify-content:space-between; border-bottom:1px dashed #eee; padding-bottom:4px;">
                <span class="text-muted">טלפון נייד:</span>
                <span id="tp-phone" style="font-family:monospace; font-weight:600;">—</span>
              </div>
              <div style="display:flex; justify-content:space-between; border-bottom:1px dashed #eee; padding-bottom:4px;">
                <span class="text-muted">כתובת דוא"ל:</span>
                <span id="tp-email" style="font-size:0.8125rem; font-weight:500;">—</span>
              </div>
              <div style="display:flex; justify-content:space-between;">
                <span class="text-muted">מנהל/ת המוסד:</span>
                <span id="tp-principal-name" style="font-weight:600;">—</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Section 2: Weekly Schedule Table -->
        <div class="card" style="margin:0; box-shadow:0 1px 3px rgba(0,0,0,0.06); border:1px solid var(--outline, #dee2e6); background:#ffffff;">
          <div class="card-header" style="padding:10px 14px; background:#f8fafc; border-bottom:1px solid #edf2f7; display:flex; justify-content:space-between; align-items:center;">
            <div style="display:flex; align-items:center; gap:6px;">
              <span style="font-size:1.1rem;">📅</span>
              <strong style="color:#0c3058; font-size:0.9rem;">מערכת שעות שבועית קבועה וימי שדה</strong>
            </div>
            <span id="tp-weekly-total-badge" class="badge" style="background:#e8f4fd; color:#0d47a1; font-weight:700;">
              סה"כ: 34 שעות
            </span>
          </div>
          <div class="card-body" style="padding:0; overflow-x:auto;">
            <table class="gov-table" style="margin:0; width:100%; font-size:0.875rem; border-collapse:collapse;">
              <thead>
                <tr style="background:#f1f5f9; border-bottom:2px solid var(--outline, #dee2e6);">
                  <th style="width:16%; padding:8px 12px;">יום בשבוע</th>
                  <th style="width:16%; text-align:center; padding:8px 12px;">שעות תקן קבועות</th>
                  <th style="width:24%; padding:8px 12px;">סוג יום</th>
                  <th style="padding:8px 12px;">הערות / פירוט כיתות קבוע</th>
                </tr>
              </thead>
              <tbody id="tp-schedule-tbody">
                <!-- Dynamically populated -->
              </tbody>
              <tfoot>
                <tr style="background:#f8fafc; font-weight:700; border-top:2px solid var(--outline, #dee2e6);">
                  <td style="padding:10px 12px;">סה"כ שבועי</td>
                  <td id="tp-foot-total-hours" style="text-align:center; color:var(--primary, #007bff); font-size:0.95rem; padding:10px 12px;">
                    34 שעות
                  </td>
                  <td id="tp-foot-field-days-count" colspan="2" style="color:#0f5132; padding:10px 12px;">
                    2 ימי שדה קבועים
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

      </div>

      <div class="modal-footer" style="padding: 12px 20px; background:#ffffff; border-top:1px solid var(--outline, #dee2e6); display:flex; justify-content:space-between; align-items:center;">
        <div id="tp-admin-actions" style="display:flex; gap:8px;"></div>
        <button type="button" class="btn btn-secondary" onclick="closeTeacherProfileModal()">
          סגור
        </button>
      </div>
    </div>
  </div>
  `;

  const container = document.createElement('div');
  container.innerHTML = modalHtml;
  document.body.appendChild(container.firstElementChild);
}

function openTeacherProfileModal(identifier) {
  if (!identifier) return;

  const users = API.getUsers();
  const cleanId = String(identifier).trim();
  
  // Find teacher by ID or by exact Name
  let teacher = users.find(u => (u.id === cleanId || u.name === cleanId) && u.role === 'teacher');
  if (!teacher) {
    teacher = users.find(u => u.id === cleanId || u.name === cleanId);
  }
  
  if (!teacher) {
    const reports = API.getReports ? API.getReports() : [];
    const rep = reports.find(r => r.teacherId === cleanId || r.teacherName === cleanId);
    if (rep) {
      teacher = {
        id: rep.teacherId || cleanId,
        name: rep.teacherName || cleanId,
        role: 'teacher',
        schoolName: rep.schoolName || '—',
        schoolCode: rep.schoolCode || '',
        municipality: rep.municipality || '—',
        district: rep.district || 'מרכז',
        supervisorName: rep.supervisorName || '—',
        phone: '—',
        email: '—',
        jobScope: 100,
        weeklySchedule: { 0: 6, 1: 6, 2: 8, 3: 6, 4: 8, 5: 0 },
        fieldDays: [2, 4]
      };
    }
  }

  if (!teacher) {
    if (typeof showToast === 'function') {
      showToast('לא נמצאו פרטי מורה במערכת', 'warning');
    } else {
      alert('לא נמצאו פרטי מורה במערכת');
    }
    return;
  }

  ensureTeacherProfileModalDOM();

  // Populate Header
  const nameEl = document.getElementById('tp-modal-name');
  if (nameEl) nameEl.textContent = teacher.name || 'מורה של"ח';
  const subEl = document.getElementById('tp-modal-subtitle');
  if (subEl) subEl.textContent = `מורה של"ח וידיעת הארץ | ת.ז. / שם משתמש: ${teacher.id || '—'}`;

  // Populate School & Role Info
  const schNameEl = document.getElementById('tp-school-name');
  if (schNameEl) schNameEl.textContent = teacher.schoolName || teacher.school_name || '—';
  const schoolCode = teacher.schoolCode || teacher.school_code;
  const schCodeEl = document.getElementById('tp-school-code');
  if (schCodeEl) schCodeEl.textContent = schoolCode ? `(סמל: ${schoolCode})` : '';
  const distEl = document.getElementById('tp-district');
  if (distEl) distEl.textContent = teacher.district || 'מרכז';
  const munEl = document.getElementById('tp-municipality');
  if (munEl) munEl.textContent = teacher.municipality || '—';
  
  const jobScopeVal = teacher.jobScope !== undefined ? teacher.jobScope : (teacher.job_percentage !== undefined ? teacher.job_percentage : 100);
  const jobScopeEl = document.getElementById('tp-job-scope');
  if (jobScopeEl) jobScopeEl.textContent = `${jobScopeVal}% משרה`;
  const supEl = document.getElementById('tp-supervisor-name');
  if (supEl) supEl.textContent = teacher.supervisorName || 'דוד לוי';

  // Populate Contact & Principal Info
  const unEl = document.getElementById('tp-username');
  if (unEl) unEl.textContent = teacher.id || '—';
  const pwEl = document.getElementById('tp-password');
  if (pwEl) pwEl.textContent = teacher.password || teacher.phone || '—';

  const phoneEl = document.getElementById('tp-phone');
  if (phoneEl) phoneEl.textContent = teacher.phone || '—';
  const emailEl = document.getElementById('tp-email');
  if (emailEl) emailEl.textContent = teacher.email || '—';
  const princEl = document.getElementById('tp-principal-name');
  if (princEl) princEl.textContent = teacher.principalName || teacher.principal_name || '—';

  // Populate Weekly Schedule
  const schedule = teacher.weeklySchedule || { 0: 6, 1: 6, 2: 8, 3: 6, 4: 8, 5: 0 };
  const fieldDays = Array.isArray(teacher.fieldDays) ? teacher.fieldDays : [2, 4];
  const notes = teacher.scheduleNotes || {
    0: 'שעות הוראה בכיתה',
    1: 'שעות הוראה בכיתה',
    2: 'יציאה לסיורי שדה שכבת ט\'',
    3: 'שעות הוראה בכיתה',
    4: 'יציאה לסיורי שדה שכבת י\'',
    5: 'יום חופשי / ללא הוראה'
  };

  const dayNames = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי'];
  const tbody = document.getElementById('tp-schedule-tbody');
  if (tbody) {
    tbody.innerHTML = '';

    let totalWeeklyHours = 0;
    let totalFieldDays = 0;

    for (let d = 0; d < 6; d++) {
      const hours = Number(schedule[d] !== undefined ? schedule[d] : 0);
      const isFieldDay = fieldDays.includes(d);
      const dayNote = notes[d] !== undefined ? notes[d] : (isFieldDay ? 'סיור שדה' : (hours > 0 ? 'שעות הוראה בכיתה' : 'יום חופשי'));

      totalWeeklyHours += hours;
      if (isFieldDay) totalFieldDays++;

      const tr = document.createElement('tr');
      tr.style.borderBottom = '1px solid #f1f5f9';

      const dayBadge = isFieldDay
        ? `<span class="badge" style="background:#d1fae5; color:#065f46; font-weight:600; padding:3px 8px;">🌿 יום שדה קבוע</span>`
        : (hours > 0 
            ? `<span class="badge" style="background:#f1f5f9; color:#475569; font-weight:500; padding:3px 8px;">📖 שעות בכיתה</span>`
            : `<span class="badge" style="background:#fef2f2; color:#991b1b; font-weight:500; padding:3px 8px;">🏖️ יום חופשי</span>`);

      tr.innerHTML = `
        <td style="padding:9px 12px;"><strong>יום ${dayNames[d]}</strong></td>
        <td style="padding:9px 12px; text-align:center; font-weight:700; color:${hours > 0 ? '#0c3058' : 'var(--text-muted, #94a3b8)'};">
          ${hours > 0 ? `${hours} שעות` : '—'}
        </td>
        <td style="padding:9px 12px;">${dayBadge}</td>
        <td style="padding:9px 12px; color:#334155;">${dayNote}</td>
      `;
      tbody.appendChild(tr);
    }

    const badgeEl = document.getElementById('tp-weekly-total-badge');
    if (badgeEl) badgeEl.textContent = `סה"כ: ${totalWeeklyHours} שעות שבועיות`;
    const footHoursEl = document.getElementById('tp-foot-total-hours');
    if (footHoursEl) footHoursEl.textContent = `${totalWeeklyHours} שעות`;
    const footFieldEl = document.getElementById('tp-foot-field-days-count');
    if (footFieldEl) footFieldEl.textContent = `${totalFieldDays} ימי שדה קבועים בשבוע`;
  }

  // Populate Admin Edit/Delete quick buttons if available on the current page
  const adminActionsEl = document.getElementById('tp-admin-actions');
  if (adminActionsEl) {
    adminActionsEl.innerHTML = '';
    const safeId = String(teacher.id || '').replace(/'/g, "\\'");
    if (typeof window.openEditUserModal === 'function') {
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-primary btn-sm';
      editBtn.innerHTML = '✏️ עריכת משתמש';
      editBtn.onclick = () => {
        closeTeacherProfileModal();
        window.openEditUserModal(teacher.id);
      };
      adminActionsEl.appendChild(editBtn);
    }
    if (typeof window.promptDeleteUser === 'function') {
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-danger btn-sm';
      delBtn.innerHTML = '🗑️ מחיקת משתמש';
      delBtn.onclick = () => {
        closeTeacherProfileModal();
        window.promptDeleteUser(teacher.id);
      };
      adminActionsEl.appendChild(delBtn);
    }
  }

  // Show modal
  openModal('modal-teacher-profile-view');
}

function closeTeacherProfileModal() {
  closeModal('modal-teacher-profile-view');
}

// Global bindings for modal
if (typeof window !== 'undefined') {
  window.openTeacherProfileModal = openTeacherProfileModal;
  window.closeTeacherProfileModal = closeTeacherProfileModal;
}
API.openTeacherProfileModal = openTeacherProfileModal;
API.closeTeacherProfileModal = closeTeacherProfileModal;

// ==========================================================================
// 7. Excel Export Utility (Hebrew UTF-8 BOM Compliant)
// ==========================================================================
function exportReportsToExcel(reports, filename = 'shalah_hours_report.csv') {
 if (!reports || reports.length === 0) {
 showToast('אין נתונים לייצוא', 'warning');
 return;
 }

  const headers = [
    'מזהה דוח',
    'חודש/שנה',
    'שם מורה',
    'שם משתמש',
    'שם בית ספר',
    'סמל מוסד',
    'מחוז',
    'רשות מקומית',
    'מנחה מחוזי',
    'סטטוס',
    'שעות נוספות',
    'שעות היעדרות',
    'מזהה חתימה דיגיטלית',
    'תאריך הגשה'
  ];

  const rows = reports.map(r => [
    `"${r.id || ''}"`,
    `"${r.month}/${r.year}"`,
    `"${r.teacherName || ''}"`,
    `"${r.teacherId || ''}"`,
    `"${r.schoolName || ''}"`,
    `"${r.schoolCode || ''}"`,
    `"${r.district || ''}"`,
    `"${r.municipality || ''}"`,
    `"${r.supervisorName || ''}"`,
    `"${(REPORT_STATUSES[r.status] && REPORT_STATUSES[r.status].label) || r.status}"`,
    r.totalOvertimeHours || 0,
    r.totalAbsenceHours || 0,
    `"${r.signatureId || 'טרם נחתם'}"`,
    `"${r.submittedAt ? r.submittedAt.slice(0, 10) : ''}"`
  ]);

 const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
 const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
 const url = URL.createObjectURL(blob);
 const link = document.createElement('a');
 link.setAttribute('href', url);
 link.setAttribute('download', filename);
 document.body.appendChild(link);
 link.click();
 document.body.removeChild(link);
 showToast('קובץ אקסל הופק בהצלחה!', 'success');
}

function exportAdminOvertimeReportsToExcel(reports, filename = 'shalah_admin_overtime_report.csv') {
  if (!reports || reports.length === 0) {
    showToast('אין דוחות מאושרים בטווח שנבחר לייצוא', 'warning');
    return false;
  }

  const escapeCsv = (val) => {
    const str = String(val !== undefined && val !== null ? val : '').replace(/"/g, '""');
    return `"${str}"`;
  };

  const headers = [
    'שם המורה',
    'תאריך דיווח שעות נוספות',
    'שעות נוספות שדווחו ביום זה',
    'יום בשבוע',
    'סיבת שעות נוספות',
    'פירוט פעילות',
    'חודש/שנה',
    'שם בית ספר',
    'מנחה',
    'תאריך אישור ממונה'
  ];

  const allUsers = (typeof API !== 'undefined' && typeof API.getUsers === 'function') ? API.getUsers() : [];
  const resolveSupervisorName = (report) => {
    let teacher = null;
    if (report.teacherId && typeof API !== 'undefined' && typeof API.getUserById === 'function') {
      teacher = API.getUserById(report.teacherId);
    }
    if (!teacher && report.teacherName && allUsers.length > 0) {
      const targetName = String(report.teacherName).trim();
      teacher = allUsers.find(u => u && u.role === 'teacher' && String(u.name || u.full_name || '').trim() === targetName) || null;
    }

    const supId = (teacher && teacher.supervisorId) || report.supervisorId || '';
    if (supId && typeof API !== 'undefined' && typeof API.getUserById === 'function') {
      const supUser = API.getUserById(supId);
      if (supUser && (supUser.name || supUser.full_name)) {
        return supUser.name || supUser.full_name;
      }
    }

    return (teacher && teacher.supervisorName) || report.supervisorName || '';
  };

  const rows = [];

  reports.forEach(r => {
    const teacherName = r.teacherName || '';
    const monthYear = `${String(r.month || '').padStart(2, '0')}/${r.year || ''}`;
    const schoolName = r.schoolName || '';
    const supervisorName = resolveSupervisorName(r);
    const approvedAtStr = r.adminApprovedAt ? formatDateTime(r.adminApprovedAt) : '';
    const days = Array.isArray(r.daysData) ? r.daysData : (Array.isArray(r.days) ? r.days : []);

    const overtimeDays = days.filter(d => d && Number(d.overtimeHours || d.overtime_hours || 0) > 0);

    if (overtimeDays.length > 0) {
      overtimeDays.forEach(d => {
        const dayNum = d.dayOfMonth || d.day_number || '';
        const formattedDate = dayNum
          ? `${String(dayNum).padStart(2, '0')}/${String(r.month || '').padStart(2, '0')}/${r.year || ''}`
          : (d.dateStr || '');
        const dayName = d.dayName || d.day_name_hebrew || '';
        const otHours = Number(d.overtimeHours !== undefined ? d.overtimeHours : (d.overtime_hours || 0));
        const otReason = d.overtimeReason || d.overtime_reason || '';
        const desc = d.description || '';

        rows.push([
          escapeCsv(teacherName),
          escapeCsv(formattedDate),
          otHours,
          escapeCsv(dayName),
          escapeCsv(otReason),
          escapeCsv(desc),
          escapeCsv(monthYear),
          escapeCsv(schoolName),
          escapeCsv(supervisorName),
          escapeCsv(approvedAtStr)
        ]);
      });
    } else {
      rows.push([
        escapeCsv(teacherName),
        escapeCsv('ללא ימי שעות נוספות'),
        Number(r.totalOvertimeHours || 0),
        escapeCsv('—'),
        escapeCsv('—'),
        escapeCsv('—'),
        escapeCsv(monthYear),
        escapeCsv(schoolName),
        escapeCsv(supervisorName),
        escapeCsv(approvedAtStr)
      ]);
    }
  });

  const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  showToast('דוח אקסל שעות נוספות לממונה הופק בהצלחה!', 'success');
  return true;
}

// ==========================================================================
// 7.1. PDF Export Utility for Approved Monthly Activity Reports
// ==========================================================================
function isReportSupervisorApproved(report) {
  if (!report) return false;
  return Boolean(
    report.supervisorApprovedAt ||
    ['pending_admin', 'supervisor_edited', 'approved_paid'].includes(report.status)
  );
}

function isReportAdminApproved(report) {
  if (!report) return false;
  const st = String(report.status || '').toLowerCase();
  return st === 'approved_paid' || st === 'approved_for_payment';
}

function isReturnedBySupervisor(report) {
  if (!report) return false;
  const st = String(report.status || '').toLowerCase();
  if (st !== 'returned' && st !== 'returned_to_teacher') return false;
  if (report.returnedByRole) {
    return String(report.returnedByRole).toLowerCase() === 'supervisor';
  }
  if (Array.isArray(report.auditHistory) && report.auditHistory.length > 0) {
    for (let i = report.auditHistory.length - 1; i >= 0; i--) {
      const entry = report.auditHistory[i];
      if (!entry) continue;
      const action = String(entry.action || '');
      const user = String(entry.user || '');
      if (action.includes('החזרת') || action.includes('החזרה')) {
        return user.includes('מנחה');
      }
    }
  }
  return Boolean(report.principalApprovedAt && report.supervisorRemarks);
}

function generateReportPDFHtml(report) {
  const monthName = HEBREW_MONTHS_NAME[(report.month || 1) - 1] || report.month;
  const days = report.daysData || [];
  
  let rowsHtml = '';
  days.forEach(d => {
    let dayBadges = '';
    const dayNum = d.dayOfMonth || d.day_number || 1;
    const vac = getMoEVacationInfo(report.year, report.month, dayNum);
    const holidayName = vac.name || d.holidayName || d.holiday_name || '';
    const isHoliday = vac.isHoliday || d.isHoliday || d.is_holiday;
    if (isHoliday) dayBadges += `<span class="pdf-tag tag-holiday">${holidayName || 'חג/חופשה'}</span>`;
    if (d.isFieldDay || d.is_field_day) dayBadges += `<span class="pdf-tag tag-field">יום שדה</span>`;
    
    const isOvertimeEdited = d.supervisorEditedOvertime !== undefined
      ? Boolean(d.supervisorEditedOvertime)
      : (Boolean(d.supervisorEdited) && !d.supervisorEditedDescription);
    const isDescEdited = Boolean(d.supervisorEditedDescription);
    const hasTwoOtReasons = Boolean((d.overtimeReason1 || '').trim() && (d.overtimeReason2 || '').trim());
    let otDisplay = d.overtimeHours ? `${d.overtimeHours}` : '-';
    if (hasTwoOtReasons && !isOvertimeEdited) {
      otDisplay = `${d.overtimeHours || 0} <span style="font-size:8.5px; color:#495057; font-weight:normal;">(${d.overtimeHours1 || 0}+${d.overtimeHours2 || 0})</span>`;
    }
    if (isOvertimeEdited && d.originalOvertime !== undefined) {
      otDisplay += ` <span class="pdf-edit-note">(מקורי: ${d.originalOvertime})</span>`;
    }

    const escPdf = (s) => String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    let descDisplay = escPdf(d.description || '-');
    if (isDescEdited && d.originalDescription !== undefined) {
      descDisplay += ` <span class="pdf-edit-note">(מקורי: ${escPdf(d.originalDescription || 'ריק')})</span>`;
    }
    
    rowsHtml += `
      <tr class="${(d.isFieldDay || d.is_field_day) ? 'row-field' : ''} ${isHoliday ? 'row-holiday' : ''}">
        <td class="col-num">${d.dayOfMonth || d.day_number || ''}</td>
        <td class="col-day"><strong>${d.dayName || d.day_name_hebrew || ''}</strong> ${dayBadges}</td>
        <td class="col-num col-fixed">${d.fixedHours || 0}</td>
        <td class="col-num">${d.absenceHours || 0}</td>
        <td>${d.absenceReason || '-'}</td>
        <td class="col-num col-ot"><strong>${otDisplay}</strong></td>
        <td>${d.overtimeReason || '-'}</td>
        <td>${d.gradeClass || '-'}</td>
        <td class="col-desc">${descDisplay}</td>
      </tr>
    `;
  });

  const supApprovedDate = report.supervisorApprovedAt ? formatDateTime(report.supervisorApprovedAt) : 'טרם אושר';
  const principalApprovedDate = report.principalApprovedAt ? formatDateTime(report.principalApprovedAt) : 'טרם אושר';
  const exportDate = formatDateTime(new Date());

  return `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
  <meta charset="UTF-8">
  <title>דוח שעות פעילות חודשי – ${report.teacherName || 'מורה'} – ${monthName} ${report.year}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Rubik:wght@300;400;500;600;700;800&display=swap" rel="stylesheet">
  <style>
    @page {
      size: A4 portrait;
      margin: 8mm 10mm;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      font-family: 'Rubik', sans-serif;
      direction: rtl;
      color: #0c3058;
      background-color: #ffffff;
      padding: 16px;
      font-size: 11px;
      line-height: 1.35;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .no-print {
      background: #0c3058;
      color: #ffffff;
      padding: 10px 16px;
      border-radius: 8px;
      margin-bottom: 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    }
    .no-print button {
      padding: 8px 18px;
      font-size: 13px;
      font-weight: 700;
      border: none;
      border-radius: 6px;
      cursor: pointer;
      font-family: 'Rubik', sans-serif;
    }
    .btn-print-action {
      background: #007bff;
      color: #ffffff;
      margin-left: 8px;
    }
    .btn-print-action:hover {
      background: #0056b3;
    }
    .btn-close-action {
      background: rgba(255,255,255,0.2);
      color: #ffffff;
    }
    .btn-close-action:hover {
      background: rgba(255,255,255,0.3);
    }
    @media print {
      .no-print {
        display: none !important;
      }
      body {
        padding: 0;
      }
    }
    .pdf-header {
      border-bottom: 2px solid #007bff;
      padding-bottom: 10px;
      margin-bottom: 12px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
    }
    .pdf-title {
      font-size: 18px;
      font-weight: 800;
      color: #0c3058;
    }
    .pdf-subtitle {
      font-size: 13px;
      color: #007bff;
      font-weight: 600;
      margin-top: 2px;
    }
    .pdf-stamp {
      border: 1.5px solid #28a745;
      background: #f4faf4;
      color: #1e7e34;
      padding: 4px 12px;
      border-radius: 6px;
      font-size: 11px;
      font-weight: 700;
      text-align: center;
    }
    .meta-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      margin-bottom: 12px;
    }
    .meta-card {
      background: #f8f9fa;
      border: 1px solid #dee2e6;
      border-radius: 6px;
      padding: 8px 10px;
    }
    .meta-card-title {
      font-size: 11px;
      font-weight: 700;
      color: #0056b3;
      border-bottom: 1px solid #e9ecef;
      padding-bottom: 4px;
      margin-bottom: 6px;
    }
    .meta-item {
      display: flex;
      justify-content: space-between;
      font-size: 10.5px;
      margin-bottom: 2px;
    }
    .meta-label {
      color: #6c757d;
      font-weight: 500;
    }
    .meta-val {
      font-weight: 600;
      color: #0c3058;
    }
    .pdf-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10px;
      margin-bottom: 12px;
    }
    .pdf-table th {
      background-color: #0c3058;
      color: #ffffff;
      padding: 6px 4px;
      font-weight: 600;
      border: 1px solid #0c3058;
      text-align: center;
    }
    .pdf-table td {
      padding: 4px 4px;
      border: 1px solid #dee2e6;
      vertical-align: middle;
    }
    .col-num {
      text-align: center;
      width: 32px;
    }
    .col-day {
      width: 80px;
    }
    .col-fixed {
      background-color: #f1f3f5;
      color: #495057;
    }
    .col-ot {
      color: #0056b3;
      background-color: #f0f7ff;
    }
    .col-desc {
      font-size: 9.5px;
    }
    .row-field {
      background-color: #f0f9fa;
    }
    .row-holiday {
      background-color: #fff9e6;
    }
    .pdf-tag {
      display: inline-block;
      font-size: 8px;
      font-weight: 700;
      padding: 1px 4px;
      border-radius: 4px;
      margin-right: 2px;
    }
    .tag-field {
      background: #e1f5fe;
      color: #0277bd;
    }
    .tag-holiday {
      background: #fff3e0;
      color: #e65100;
    }
    .pdf-edit-note {
      font-size: 8.5px;
      color: #c82333;
      display: block;
    }
    .pdf-table tfoot td {
      background-color: #e9ecef;
      font-weight: 700;
      font-size: 11px;
      border: 1px solid #ced4da;
      padding: 6px 4px;
    }
    .remarks-box {
      border: 1px solid #ffeeba;
      background: #fffdf5;
      border-radius: 6px;
      padding: 6px 10px;
      font-size: 10px;
      margin-bottom: 8px;
    }
    .pdf-footer-sign {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
      margin-top: 10px;
      padding-top: 8px;
      border-top: 1px dashed #ced4da;
    }
    .sign-box {
      border: 1px solid #e9ecef;
      background: #fafbfc;
      border-radius: 6px;
      padding: 6px 8px;
      font-size: 9.5px;
      text-align: center;
    }
    .sign-title {
      font-weight: 700;
      color: #0056b3;
      margin-bottom: 3px;
    }
    .sign-status {
      color: #28a745;
      font-weight: 700;
    }
  </style>
</head>
<body>
  <div class="no-print">
    <div>
      <span style="font-size:14px; font-weight:700;">📄 תצוגת דוח פעילות להורדה כקובץ PDF</span>
      <span style="font-size:12px; opacity:0.85; margin-right:12px;">בחר "שמור כ-PDF" (Save as PDF) בחלון ההדפסה</span>
    </div>
    <div>
      <button class="btn-print-action" onclick="window.print()">🖨️ שמירה כ-PDF / הדפסה</button>
      <button class="btn-close-action" onclick="window.close()">סגירה</button>
    </div>
  </div>

  <div class="pdf-header">
    <div>
      <div class="pdf-title">מערכת דיווח שעות פעילות – תחום של"ח וידיעת הארץ</div>
      <div class="pdf-subtitle">דוח שעות חודשי מאושר לחודש ${monthName} ${report.year}</div>
    </div>
    <div class="pdf-stamp">
      ✓ אושר ע"י מנחה מחוזי<br>
      <span style="font-size:9px; font-weight:500;">מזהה: ${report.signatureId || report.id}</span>
    </div>
  </div>

  <div class="meta-grid">
    <div class="meta-card">
      <div class="meta-card-title">פרטי המורה ומוסד החינוך</div>
      <div class="meta-item"><span class="meta-label">שם המורה:</span><span class="meta-val">${report.teacherName || '-'}</span></div>
      <div class="meta-item"><span class="meta-label">שם משתמש:</span><span class="meta-val">${report.teacherId || '-'}</span></div>
      <div class="meta-item"><span class="meta-label">מוסד חינוכי:</span><span class="meta-val">${report.schoolName || '-'}</span></div>
      <div class="meta-item"><span class="meta-label">סמל מוסד:</span><span class="meta-val">${report.schoolCode || '-'}</span></div>
      <div class="meta-item"><span class="meta-label">מחוז ורשות:</span><span class="meta-val">${report.district || '-'} • ${report.municipality || '-'}</span></div>
    </div>

    <div class="meta-card">
      <div class="meta-card-title">סטטוס ואישורים רשמיים</div>
      <div class="meta-item"><span class="meta-label">סטטוס דוח:</span><span class="meta-val" style="color:#28a745;">${(REPORT_STATUSES[report.status] && REPORT_STATUSES[report.status].label) || 'מאושר'}</span></div>
      <div class="meta-item"><span class="meta-label">מנחה מאשר:</span><span class="meta-val">${report.supervisorName || 'מנחה מחוזי'}</span></div>
      <div class="meta-item"><span class="meta-label">תאריך אישור מנחה:</span><span class="meta-val">${supApprovedDate}</span></div>
      <div class="meta-item"><span class="meta-label">מנהל/ת בי"ס:</span><span class="meta-val">${report.principalName || 'מנהל/ת'}</span></div>
      <div class="meta-item"><span class="meta-label">תאריך אישור מנהל/ת:</span><span class="meta-val">${principalApprovedDate}</span></div>
    </div>

    <div class="meta-card">
      <div class="meta-card-title">סיכום שעות חודשי</div>
      <div class="meta-item"><span class="meta-label">סה"כ שעות נוספות:</span><span class="meta-val" style="color:#0056b3; font-size:12px;">${report.totalOvertimeHours || 0} שעות</span></div>
      <div class="meta-item"><span class="meta-label">סה"כ שעות היעדרות:</span><span class="meta-val">${report.totalAbsenceHours || 0} שעות</span></div>
      <div class="meta-item"><span class="meta-label">תאריך הגשה:</span><span class="meta-val">${report.submittedAt ? report.submittedAt.slice(0,10) : '-'}</span></div>
      <div class="meta-item"><span class="meta-label">הופק בתאריך:</span><span class="meta-val">${exportDate}</span></div>
    </div>
  </div>

  ${(() => {
    const prepSummary = API.getTeacherYearlyPrepHoursSummary(report.teacherId, report.year, report.month, report);
    return `<div class="remarks-box" style="background:#f0f7ff; border-color:#90caf9; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
      <div><strong>📊 סה"כ שעות הכנה מצטברות בשנת הלימודים (${prepSummary.schoolYearLabel}):</strong></div>
      <div style="display:flex; gap:14px; flex-wrap:wrap;">
        <span>הכנה לכנס סוכות: <strong>${prepSummary.sukkot} שעות</strong></span>
        <span>•</span>
        <span>הכנה לכנס חנוכה: <strong>${prepSummary.hanukkah} שעות</strong></span>
        <span>•</span>
        <span>הכנה לכנס פסח: <strong>${prepSummary.passover} שעות</strong></span>
        <span>•</span>
        <span>הכנה לקיץ: <strong>${prepSummary.summer} שעות</strong></span>
      </div>
    </div>`;
  })()}

  ${report.supervisorRemarks ? `<div class="remarks-box"><strong>הערות מנחה מחוזי:</strong> ${report.supervisorRemarks}</div>` : ''}
  ${report.principalRemarks ? `<div class="remarks-box"><strong>הערות מנהל/ת מוסד:</strong> ${report.principalRemarks}</div>` : ''}
  ${Array.isArray(report.attachments) && report.attachments.length > 0 ? `<div class="remarks-box" style="background:#f0f7ff; border-color:#b8daff;"><strong>📎 נספחים ואישורים שצורפו לדוח (${report.attachments.length}):</strong> ${report.attachments.map(a => `${a.name || a.original_filename || 'נספח'}${a.size ? ` (${a.size})` : ''}`).join(' • ')}</div>` : ''}

  <table class="pdf-table">
    <thead>
      <tr>
        <th style="width:28px;">יום</th>
        <th style="width:110px;">יום בשבוע ומועדי חופשה</th>
        <th style="width:40px;">שעות קבועות</th>
        <th style="width:40px;">שעות היעדרות</th>
        <th style="width:70px;">סיבת היעדרות</th>
        <th style="width:45px;">שעות נוספות</th>
        <th style="width:75px;">סיבת שעות נוספות</th>
        <th style="width:60px;">שכבה/כיתה</th>
        <th>פירוט הפעילות</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
    <tfoot>
      <tr>
        <td colspan="3" style="text-align:left; padding-left:10px;">סה"כ חודשי:</td>
        <td class="col-num">${report.totalAbsenceHours || 0}</td>
        <td></td>
        <td class="col-num col-ot" style="color:#0056b3;">${report.totalOvertimeHours || 0}</td>
        <td colspan="3"></td>
      </tr>
    </tfoot>
  </table>

  <div class="pdf-footer-sign">
    <div class="sign-box">
      <div class="sign-title">הצהרת המורה</div>
      <div class="sign-status">✓ נחתם ואושר דיגיטלית</div>
      <div style="color:#6c757d; font-size:8.5px;">${report.teacherName || ''}</div>
    </div>
    <div class="sign-box">
      <div class="sign-title">אישור מנהל/ת בית הספר</div>
      <div class="sign-status" style="color:${report.principalApprovedAt ? '#28a745' : '#6c757d'};">${report.principalApprovedAt ? '✓ אושר דיגיטלית' : 'טרם אושר ע"י מנהל/ת (אושר ע"י מנחה)'}</div>
      <div style="color:#6c757d; font-size:8.5px;">${report.principalName || ''} (${principalApprovedDate})</div>
    </div>
    <div class="sign-box">
      <div class="sign-title">אישור מנחה של"ח מחוזי</div>
      <div class="sign-status">✓ נבדק ואושר</div>
      <div style="color:#6c757d; font-size:8.5px;">${report.supervisorName || ''} (${supApprovedDate})</div>
    </div>
  </div>

  <script>
    window.addEventListener('DOMContentLoaded', () => {
      setTimeout(() => {
        window.print();
      }, 500);
    });
  </script>
</body>
</html>`;
}

function exportReportToPDF(report) {
  if (!report) {
    showToast('לא נמצא דוח להורדה', 'error');
    return;
  }
  
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    showToast('נא לאפשר חלונות קופצים בדפדפן כדי להוריד את קובץ ה-PDF', 'warning');
    return;
  }
  
  const htmlContent = generateReportPDFHtml(report);
  printWindow.document.open();
  printWindow.document.write(htmlContent);
  printWindow.document.close();
}

// ==========================================================================
// 8. Helper Functions & School-Year Preparation Hours Summary
// ==========================================================================
function getSchoolYearStart(year, month) {
  const y = Number(year) || new Date().getFullYear();
  const m = Number(month) || (new Date().getMonth() + 1);
  // שנת הלימודים מתחילה בחודש ספטמבר (9) ונמשכת עד אוגוסט (8) של השנה העוקבת
  return m >= 9 ? y : y - 1;
}

function matchPrepEventKey(reasonStr) {
  const r = String(reasonStr || '').trim();
  if (!r) return null;
  if (r === 'הכנה לסוכות' || r === 'הכנה לכנס סוכות' || r === 'כנס סוכות') return 'sukkot';
  if (r === 'הכנה לחנוכה' || r === 'הכנה לכנס חנוכה' || r === 'כנס חנוכה') return 'hanukkah';
  if (r === 'הכנה לפסח' || r === 'הכנה לכנס פסח' || r === 'כנס פסח') return 'passover';
  if (r === 'הכנה לקיץ' || r === 'הכנה לכנס קיץ') return 'summer';
  return null;
}

function getTeacherYearlyPrepHoursSummary(teacherId, refYear, refMonth, currentReportOverride = null) {
  const schoolYearStart = getSchoolYearStart(refYear, refMonth);
  const schoolYearEnd = schoolYearStart + 1;

  const cleanId = stripInvisibleChars(String(teacherId || (currentReportOverride && currentReportOverride.teacherId) || ''));
  let teacherReports = [];
  if (cleanId && typeof API !== 'undefined' && typeof API.getReports === 'function') {
    const all = API.getReports();
    teacherReports = all.filter(r => {
      if (!r) return false;
      const rid = stripInvisibleChars(String(r.teacherId || r.teacher_id || ''));
      return rid === cleanId;
    });
  }

  // Merge or override with currentReportOverride so live edits in the open report are reflected immediately
  const effectiveReports = [];
  let overrideApplied = false;

  for (const r of teacherReports) {
    if (
      currentReportOverride &&
      ((currentReportOverride.id && r.id === currentReportOverride.id) ||
        (Number(r.year) === Number(currentReportOverride.year) && Number(r.month) === Number(currentReportOverride.month)))
    ) {
      effectiveReports.push(currentReportOverride);
      overrideApplied = true;
    } else {
      effectiveReports.push(r);
    }
  }

  if (currentReportOverride && !overrideApplied) {
    const overrideTeacherId = stripInvisibleChars(String(currentReportOverride.teacherId || currentReportOverride.teacher_id || ''));
    if (!cleanId || !overrideTeacherId || overrideTeacherId === cleanId) {
      effectiveReports.push(currentReportOverride);
    }
  }

  const totals = {
    schoolYearStart,
    schoolYearEnd,
    schoolYearLabel: `${schoolYearStart}–${schoolYearEnd}`,
    sukkot: 0,
    hanukkah: 0,
    passover: 0,
    summer: 0,
    totalPrepHours: 0
  };

  for (const rep of effectiveReports) {
    if (!rep) continue;
    const repSchoolYear = getSchoolYearStart(rep.year, rep.month);
    if (repSchoolYear !== schoolYearStart) continue;

    const days = Array.isArray(rep.daysData) ? rep.daysData : (Array.isArray(rep.days) ? rep.days : []);
    for (const day of days) {
      if (!day) continue;

      let r1 = day.overtimeReason1 !== undefined ? String(day.overtimeReason1 || '').trim() : '';
      let r2 = day.overtimeReason2 !== undefined ? String(day.overtimeReason2 || '').trim() : '';

      const rawCombined = String(day.overtimeReason || day.overtime_reason || '').trim();
      if (!r1 && rawCombined) {
        if (rawCombined.includes(' + ')) {
          const parts = rawCombined.split(/\s*\+\s*/);
          r1 = (parts[0] || '').trim();
          r2 = (parts[1] || '').trim();
        } else {
          r1 = rawCombined;
          r2 = '';
        }
      }

      const hasTwoReasons = Boolean(r1 && r2);
      if (hasTwoReasons) {
        const h1 = Math.round(Number(day.overtimeHours1 !== undefined && day.overtimeHours1 !== '' ? day.overtimeHours1 : (day.overtimeHours || day.overtime_hours || 0)) || 0);
        const h2 = Math.round(Number(day.overtimeHours2 || 0) || 0);
        const k1 = matchPrepEventKey(r1);
        const k2 = matchPrepEventKey(r2);
        if (k1 && h1 > 0) totals[k1] += h1;
        if (k2 && h2 > 0) totals[k2] += h2;
      } else if (r1) {
        const h1 = Math.round(Number(day.overtimeHours !== undefined && day.overtimeHours !== '' ? day.overtimeHours : (day.overtimeHours1 !== undefined ? day.overtimeHours1 : (day.overtime_hours || 0))) || 0);
        const k1 = matchPrepEventKey(r1);
        if (k1 && h1 > 0) totals[k1] += h1;
      }
    }
  }

  totals.totalPrepHours = totals.sukkot + totals.hanukkah + totals.passover + totals.summer;
  return totals;
}

function renderYearlyPrepHoursBannerHtml(summary) {
  if (!summary) return '';
  return `
    <div class="yearly-prep-summary-banner" style="background:linear-gradient(135deg, #f0f7ff 0%, #e6f2ff 100%); border:1px solid #b8daff; border-right:4px solid var(--primary, #0056b3); border-radius:8px; padding:10px 14px;">
      <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
        <div style="font-weight:700; color:#0c3058; font-size:0.875rem; display:flex; align-items:center; gap:6px;">
          <span>📊</span>
          <span>סה"כ שעות שדווחו עד כה בשנת הלימודים (${summary.schoolYearLabel}) בהכנה לכנסים ולקיץ:</span>
        </div>
        <span style="font-size:0.75rem; color:#495057; background:#ffffff; padding:2px 8px; border-radius:12px; border:1px solid #dee2e6;">
          חישוב מצטבר מספטמבר ${summary.schoolYearStart} ועד תחילת שנת הלימודים הבאה (אוגוסט ${summary.schoolYearEnd})
        </span>
      </div>
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(155px, 1fr)); gap:8px;">
        <div style="background:#ffffff; border:1px solid #cfe2ff; border-radius:6px; padding:6px 10px; display:flex; align-items:center; justify-content:space-between;">
          <span style="font-size:0.8125rem; color:#2c3e50; font-weight:600;">הכנה לכנס סוכות:</span>
          <strong class="prep-hours-val" data-prep-event="sukkot" style="font-size:0.95rem; color:#0056b3;">${summary.sukkot} שעות</strong>
        </div>
        <div style="background:#ffffff; border:1px solid #cfe2ff; border-radius:6px; padding:6px 10px; display:flex; align-items:center; justify-content:space-between;">
          <span style="font-size:0.8125rem; color:#2c3e50; font-weight:600;">הכנה לכנס חנוכה:</span>
          <strong class="prep-hours-val" data-prep-event="hanukkah" style="font-size:0.95rem; color:#0056b3;">${summary.hanukkah} שעות</strong>
        </div>
        <div style="background:#ffffff; border:1px solid #cfe2ff; border-radius:6px; padding:6px 10px; display:flex; align-items:center; justify-content:space-between;">
          <span style="font-size:0.8125rem; color:#2c3e50; font-weight:600;">הכנה לכנס פסח:</span>
          <strong class="prep-hours-val" data-prep-event="passover" style="font-size:0.95rem; color:#0056b3;">${summary.passover} שעות</strong>
        </div>
        <div style="background:#ffffff; border:1px solid #cfe2ff; border-radius:6px; padding:6px 10px; display:flex; align-items:center; justify-content:space-between;">
          <span style="font-size:0.8125rem; color:#2c3e50; font-weight:600;">הכנה לקיץ:</span>
          <strong class="prep-hours-val" data-prep-event="summer" style="font-size:0.95rem; color:#0056b3;">${summary.summer} שעות</strong>
        </div>
      </div>
    </div>
  `;
}

function formatDateTime(d) {
  const date = typeof d === 'string' ? new Date(d) : d;
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} ${hours}:${minutes}`;
}

function formatMonthYear(year, month) {
  const m = parseInt(month, 10);
  const monthName = HEBREW_MONTHS_NAME[m - 1] || month;
  return `${monthName} ${year}`;
}

function generateMockHash(report) {
  const str = `${report.id}-${report.totalPayableHours}-${Date.now()}`;
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash).toString(16).padStart(32, '0').slice(0, 32);
}

// Ensure global accessibility
window.API = API;
API.getSchoolYearStart = getSchoolYearStart;
API.getTeacherYearlyPrepHoursSummary = getTeacherYearlyPrepHoursSummary;
API.renderYearlyPrepHoursBannerHtml = renderYearlyPrepHoursBannerHtml;
window.getSchoolYearStart = getSchoolYearStart;
window.getTeacherYearlyPrepHoursSummary = getTeacherYearlyPrepHoursSummary;
window.renderYearlyPrepHoursBannerHtml = renderYearlyPrepHoursBannerHtml;
window.openReportAttachment = (reportId, attIndexOrId) => API.openReportAttachment(reportId, attIndexOrId);
window.openModal = openModal;
window.closeModal = closeModal;
window.showToast = showToast;
window.formatDateTime = formatDateTime;
window.formatMonthYear = formatMonthYear;
window.exportReportsToExcel = exportReportsToExcel;
window.exportAdminOvertimeReportsToExcel = exportAdminOvertimeReportsToExcel;
API.exportAdminOvertimeReportsToExcel = exportAdminOvertimeReportsToExcel;
window.exportReportToPDF = exportReportToPDF;
window.isReportSupervisorApproved = isReportSupervisorApproved;
window.isReportAdminApproved = isReportAdminApproved;
window.isReturnedBySupervisor = isReturnedBySupervisor;
window.generateReportPDFHtml = generateReportPDFHtml;
window.ABSENCE_REASONS = ABSENCE_REASONS;
window.OVERTIME_REASONS = OVERTIME_REASONS;
API.ABSENCE_REASONS = ABSENCE_REASONS;
API.OVERTIME_REASONS = OVERTIME_REASONS;
window.REPORT_STATUSES = REPORT_STATUSES;
window.HEBREW_MONTHS_NAME = HEBREW_MONTHS_NAME;
window.HEBREW_DAYS_NAME = HEBREW_DAYS_NAME;
window.getAvailableReportingMonths = getAvailableReportingMonths;
window.isMonthOpenForReporting = isMonthOpenForReporting;

// ==========================================================================
// 9. Reusable Graphic Signature Pad Component
// ==========================================================================
class GraphicSignaturePad {
  constructor(canvasElement, clearBtnElement) {
    this.canvas = canvasElement;
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');
    this.isDrawing = false;
    this.hasDrawn = false;
    this.clearBtn = clearBtnElement;

    this.initCanvas();
    this.initEvents();
  }

  initCanvas() {
    const rect = this.canvas.getBoundingClientRect();
    this.canvas.width = rect.width || 400;
    this.canvas.height = rect.height || 140;

    this.ctx.strokeStyle = '#0c3058';
    this.ctx.lineWidth = 2.5;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
  }

  initEvents() {
    const getPos = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      return {
        x: (clientX - rect.left) * (this.canvas.width / (rect.width || 1)),
        y: (clientY - rect.top) * (this.canvas.height / (rect.height || 1))
      };
    };

    const start = (e) => {
      e.preventDefault();
      this.isDrawing = true;
      const pos = getPos(e);
      this.ctx.beginPath();
      this.ctx.moveTo(pos.x, pos.y);
    };

    const draw = (e) => {
      if (!this.isDrawing) return;
      e.preventDefault();
      const pos = getPos(e);
      this.ctx.lineTo(pos.x, pos.y);
      this.ctx.stroke();
      this.hasDrawn = true;
    };

    const stop = () => {
      this.isDrawing = false;
    };

    this.canvas.addEventListener('mousedown', start);
    this.canvas.addEventListener('mousemove', draw);
    window.addEventListener('mouseup', stop);

    this.canvas.addEventListener('touchstart', start, { passive: false });
    this.canvas.addEventListener('touchmove', draw, { passive: false });
    window.addEventListener('touchend', stop);

    if (this.clearBtn) {
      this.clearBtn.addEventListener('click', (e) => {
        e.preventDefault();
        this.clear();
      });
    }
  }

  clear() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.hasDrawn = false;
  }

  toDataURL() {
    return this.hasDrawn ? this.canvas.toDataURL('image/png') : null;
  }
}

// Global window bindings
if (typeof window !== 'undefined') {
  window.STORAGE_KEYS = STORAGE_KEYS;
  window.API = API;
  window.REPORT_STATUSES = REPORT_STATUSES;
  window.HEBREW_MONTHS_NAME = HEBREW_MONTHS_NAME;
  window.HEBREW_DAYS_NAME = HEBREW_DAYS_NAME;
  window.showToast = showToast;
  window.openModal = openModal;
  window.closeModal = closeModal;
}


// Auto-sync Firestore users and reports silently in background on startup
if (typeof window !== 'undefined' && typeof fetch !== 'undefined') {
  API.syncUsersWithFirestore().then(() => {
    window.dispatchEvent(new CustomEvent('shalah:users-synced'));
  }).catch(e => console.warn('Background Firestore users sync warning:', e));

  API.syncReportsWithFirestore().then(() => {
    window.dispatchEvent(new CustomEvent('shalah:reports-synced'));
  }).catch(e => console.warn('Background Firestore reports sync warning:', e));
}
