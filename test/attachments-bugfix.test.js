const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { FirestoreDB } = require('../functions/db/firestore-db');

async function runAttachmentTests() {
  console.log('=== Running Report Attachments Bugfix Verification Tests ===\n');
  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      console.log(`✅ PASS: ${name}`);
      passed++;
    } catch (err) {
      console.log(`❌ FAIL: ${name} -> ${err.message}`);
      failed++;
    }
  }

  const testReportId = 'REP-TEST-ATT-9999';
  const samplePdfContent = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF', 'utf8');
  const sampleDataUrl = `data:application/pdf;base64,${samplePdfContent.toString('base64')}`;

  await test('1. FirestoreDB.saveAttachmentFile & getAttachmentFile stores and retrieves binary file content', async () => {
    assert.strictEqual(typeof FirestoreDB.saveAttachmentFile, 'function', 'FirestoreDB.saveAttachmentFile must exist');
    assert.strictEqual(typeof FirestoreDB.getAttachmentFile, 'function', 'FirestoreDB.getAttachmentFile must exist');

    const savedMeta = await FirestoreDB.saveAttachmentFile(testReportId, {
      name: 'אישור_מחלה_בדיקה.pdf',
      type: 'application/pdf',
      size: '12 KB',
      sizeBytes: samplePdfContent.length,
      dataUrl: sampleDataUrl
    });

    assert(savedMeta && savedMeta.id, 'Attachment metadata must have an id');
    assert.strictEqual(savedMeta.name, 'אישור_מחלה_בדיקה.pdf');
    assert.strictEqual(savedMeta.url, `/api/upload/${savedMeta.id}`);

    const fetchedFile = await FirestoreDB.getAttachmentFile(savedMeta.id);
    assert(fetchedFile && fetchedFile.buffer, 'getAttachmentFile must return a buffer');
    assert.strictEqual(fetchedFile.buffer.toString('utf8'), samplePdfContent.toString('utf8'), 'Retrieved PDF content must match uploaded content');

    await FirestoreDB.deleteAttachmentFile(savedMeta.id);
  });

  await test('2. FirestoreDB.saveReport automatically extracts inline dataUrl attachments into report_attachments and persists attachment metadata on report', async () => {
    const reportObj = {
      id: testReportId,
      teacherId: 'test_teacher_att',
      teacherName: 'מורה בדיקה',
      year: 2026,
      month: 10,
      status: 'pending_principal',
      attachments: [
        {
          name: 'אישור_סיור.pdf',
          size: '15 KB',
          type: 'application/pdf',
          uploadDate: '2026-11-01',
          dataUrl: sampleDataUrl
        }
      ]
    };

    try {
      const savedReport = await FirestoreDB.saveReport(reportObj);
      assert(savedReport && Array.isArray(savedReport.attachments), 'Saved report must have attachments array');
      assert.strictEqual(savedReport.attachments.length, 1, 'Saved report must have 1 attachment');
      const att = savedReport.attachments[0];
      assert(att.id, 'Attachment on saved report must have an id');
      assert.strictEqual(att.url, `/api/upload/${att.id}`, 'Attachment on saved report must have a download/view url');
      assert(!att.dataUrl, 'Inline dataUrl should be stripped from main report document after storing in report_attachments');

      const fileRecord = await FirestoreDB.getAttachmentFile(att.id);
      assert(fileRecord && fileRecord.buffer, 'Attachment file must be retrievable from report_attachments');
      assert.strictEqual(fileRecord.buffer.toString('utf8'), samplePdfContent.toString('utf8'));

      await FirestoreDB.deleteAttachmentFile(att.id);
    } finally {
      await FirestoreDB.deleteReport(testReportId);
    }
  });

  await test('3. Frontend role views (teacher, principal, supervisor, admin, site-admin) use openReportAttachment and do not use fake toasts/alerts', async () => {
    const teacherJs = fs.readFileSync(path.join(__dirname, '../public/js/teacher.js'), 'utf8');
    const principalJs = fs.readFileSync(path.join(__dirname, '../public/js/principal.js'), 'utf8');
    const supervisorJs = fs.readFileSync(path.join(__dirname, '../public/js/supervisor.js'), 'utf8');
    const adminJs = fs.readFileSync(path.join(__dirname, '../public/js/admin.js'), 'utf8');
    const siteAdminJs = fs.readFileSync(path.join(__dirname, '../public/js/site-admin.js'), 'utf8');
    const siteAdminHtml = fs.readFileSync(path.join(__dirname, '../public/site-admin.html'), 'utf8');

    assert(teacherJs.includes('openReportAttachment'), 'teacher.js must support opening attachments via openReportAttachment');
    assert(principalJs.includes('openReportAttachment'), 'principal.js must open attachments via openReportAttachment');
    assert(!principalJs.includes("נפתח לתצוגה', 'info')"), 'principal.js must not use fake toast instead of opening attachment');
    assert(supervisorJs.includes('openReportAttachment'), 'supervisor.js must open attachments via openReportAttachment');
    assert(adminJs.includes('openReportAttachment'), 'admin.js must open attachments via openReportAttachment');
    assert(!adminJs.includes("alert('פתיחת נספח:"), 'admin.js must not use fake alert for attachments');
    assert(siteAdminJs.includes('openReportAttachment'), 'site-admin.js must render and open report attachments');
    assert(siteAdminHtml.includes('view-rep-attachments-list'), 'site-admin.html view report modal must include attachments container');
  });

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runAttachmentTests().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
