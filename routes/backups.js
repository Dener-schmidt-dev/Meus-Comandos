const express = require('express');
const backupService = require('../services/backup');

const router = express.Router();

router.get('/', function(req, res) {
  try {
    const backups = backupService.listBackups();
    res.json(backups);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/uploads-info', function(req, res) {
  try {
    res.json(backupService.getUploadsInfo());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/create', async function(req, res) {
  try {
    const result = await backupService.createBackup();
    res.json({ success: true, ...result });
  } catch (err) {
    const emailNotifications = require('../services/emailNotifications');
    emailNotifications.notifyBackupFailure(err.message).catch(function() {});
    res.status(500).json({ error: err.message });
  }
});

router.post('/restore/:filename', async function(req, res) {
  try {
    const body = req.body || {};
    const result = await backupService.restoreBackup(req.params.filename, {
      restoreUploads: !!body.restoreUploads,
      restoreSettings: body.restoreSettings !== false,
      fromDrive: body.fromDrive !== false
    });
    res.json({ success: true, restored: result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/restore-uploads/:filename', async function(req, res) {
  try {
    const body = req.body || {};
    const result = await backupService.restoreUploadsForBackup(req.params.filename, {
      fromDrive: body.fromDrive !== false
    });
    res.json({ success: true, restored: result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
