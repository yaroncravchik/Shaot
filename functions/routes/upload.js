const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const { db } = require('../db/database');
const { FirestoreDB } = require('../db/firestore-db');

const uploadDir = path.join(os.tmpdir(), 'shalah_uploads');
try {
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
} catch (e) {}

let multer = null;
let uploadMiddleware = null;

try {
  multer = require('multer');

  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname) || '';
      const uniqueName = `att_${Date.now()}_${crypto.randomUUID().substring(0, 8)}${ext}`;
      cb(null, uniqueName);
    }
  });

  const fileFilter = (req, file, cb) => {
    const allowedMimes = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg'];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('סוג קובץ לא נתמך. ניתן להעלות קובצי PDF, PNG או JPG בלבד.'), false);
    }
  };

  uploadMiddleware = multer({
    storage,
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
    fileFilter
  }).single('file');
} catch (e) {
  uploadMiddleware = (req, res, next) => next();
}

/**
 * POST /api/upload/:reportId
 * Upload an attachment (supports JSON base64 payload and multipart/form-data)
 */
router.post('/:reportId', async (req, res) => {
  try {
    const { reportId } = req.params;

    // 1. JSON payload with dataUrl or base64Data (preferred for Cloud Functions v2)
    if (req.body && (req.body.dataUrl || req.body.base64Data)) {
      const savedMeta = await FirestoreDB.saveAttachmentFile(reportId, {
        id: req.body.id,
        name: req.body.name || req.body.original_filename || 'נספח',
        type: req.body.type || req.body.mime_type || 'application/pdf',
        size: req.body.size,
        sizeBytes: req.body.sizeBytes || req.body.file_size,
        uploadDate: req.body.uploadDate,
        dataUrl: req.body.dataUrl,
        base64Data: req.body.base64Data
      }, true);

      return res.json({
        success: true,
        message: 'הקובץ הועלה ונשמר בהצלחה.',
        attachment: savedMeta
      });
    }

    // 2. Fallback to multipart/form-data via multer
    if (!multer) {
      return res.status(400).json({ success: false, error: 'לא התקבלו נתוני קובץ להעלאה.' });
    }

    uploadMiddleware(req, res, async err => {
      if (err) {
        return res.status(400).json({ success: false, error: err.message || 'שגיאה בהעלאת הקובץ.' });
      }

      try {
        const file = req.file;
        if (!file) {
          return res.status(400).json({ success: false, error: 'לא נבחר קובץ להעלאה.' });
        }

        const fileBuffer = fs.readFileSync(file.path);
        const savedMeta = await FirestoreDB.saveAttachmentFile(reportId, {
          name: file.originalname,
          type: file.mimetype,
          sizeBytes: file.size,
          buffer: fileBuffer
        }, true);

        if (file.path && fs.existsSync(file.path)) {
          try { fs.unlinkSync(file.path); } catch (e) {}
        }

        return res.json({
          success: true,
          message: 'הקובץ הועלה ונשמר בהצלחה.',
          attachment: savedMeta
        });
      } catch (innerErr) {
        console.error('Save attachment error:', innerErr);
        return res.status(500).json({ success: false, error: 'שגיאה בשמירת נתוני הקובץ.' });
      }
    });
  } catch (err) {
    console.error('Upload route error:', err);
    return res.status(500).json({ success: false, error: 'שגיאה בהעלאת הקובץ: ' + err.message });
  }
});

/**
 * GET /api/upload/:fileId
 * Download / View an attachment from Cloud Firestore (or local fallback)
 */
router.get('/:fileId', async (req, res) => {
  try {
    const { fileId } = req.params;

    // 1. Check Cloud Firestore report_attachments first
    if (FirestoreDB && typeof FirestoreDB.getAttachmentFile === 'function') {
      const fsAtt = await FirestoreDB.getAttachmentFile(fileId);
      if (fsAtt && fsAtt.buffer && fsAtt.buffer.length > 0) {
        const mimeType = fsAtt.mime_type || fsAtt.type || 'application/octet-stream';
        const fileName = fsAtt.original_filename || fsAtt.name || 'attachment';
        res.setHeader('Content-Type', mimeType);
        res.setHeader('Content-Length', fsAtt.buffer.length);
        res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(fileName)}`);
        return res.send(fsAtt.buffer);
      }
    }

    // 2. Fallback to local database if present
    const attachment = db ? db.prepare('SELECT * FROM report_attachments WHERE id = ?').get(fileId) : null;
    if (!attachment) {
      return res.status(404).json({ success: false, error: 'קובץ לא נמצא.' });
    }

    const filePath = attachment.file_path || path.join(uploadDir, attachment.stored_filename);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, error: 'קובץ פיזי לא נמצא בשרת.' });
    }

    res.setHeader('Content-Type', attachment.mime_type || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(attachment.original_filename)}`);
    return res.sendFile(filePath);
  } catch (err) {
    console.error('Get attachment error:', err);
    return res.status(500).json({ success: false, error: 'שגיאה בהורדת הקובץ.' });
  }
});

module.exports = router;
