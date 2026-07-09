const express = require('express');
const settingsStore = require('../services/settingsStore');
const googleDrive = require('../services/googleDrive');
const googleCalendar = require('../services/googleCalendar');
const googleTasks = require('../services/googleTasks');
const googleGmail = require('../services/googleGmail');
const googleStatus = require('../services/googleStatus');
const whatsapp = require('../services/whatsapp');
const emailNotifications = require('../services/emailNotifications');

const router = express.Router();

router.get('/', function(req, res) {
  try {
    res.json(settingsStore.getPublicSettings());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/', function(req, res) {
  try {
    var body = req.body || {};
    var partial = {};

    if (body.googleDrive) {
      partial.googleDrive = {};
      if (body.googleDrive.uploadOnBackup !== undefined) {
        partial.googleDrive.uploadOnBackup = !!body.googleDrive.uploadOnBackup;
      }
      if (body.googleDrive.includeUploadsOnBackup !== undefined) {
        partial.googleDrive.includeUploadsOnBackup = !!body.googleDrive.includeUploadsOnBackup;
      }
    }

    if (body.googleCalendar) {
      partial.googleCalendar = {};
      if (body.googleCalendar.syncEnabled !== undefined) {
        partial.googleCalendar.syncEnabled = !!body.googleCalendar.syncEnabled;
      }
      if (body.googleCalendar.syncOnOpen !== undefined) {
        partial.googleCalendar.syncOnOpen = !!body.googleCalendar.syncOnOpen;
      }
      if (body.googleCalendar.calendarId !== undefined) {
        partial.googleCalendar.calendarId = String(body.googleCalendar.calendarId || 'primary');
      }
    }

    if (body.googleTasks) {
      partial.googleTasks = {};
      if (body.googleTasks.syncEnabled !== undefined) {
        partial.googleTasks.syncEnabled = !!body.googleTasks.syncEnabled;
      }
      if (body.googleTasks.syncOnOpen !== undefined) {
        partial.googleTasks.syncOnOpen = !!body.googleTasks.syncOnOpen;
      }
    }

    if (body.googleGmail) {
      partial.googleGmail = {};
      var gm = body.googleGmail;
      if (gm.enabled !== undefined) partial.googleGmail.enabled = !!gm.enabled;
      if (gm.notifyAgendamentos !== undefined) partial.googleGmail.notifyAgendamentos = !!gm.notifyAgendamentos;
      if (gm.notifyBackup !== undefined) partial.googleGmail.notifyBackup = !!gm.notifyBackup;
      if (gm.weeklyDigest !== undefined) partial.googleGmail.weeklyDigest = !!gm.weeklyDigest;
      if (gm.digestDay !== undefined) partial.googleGmail.digestDay = parseInt(gm.digestDay, 10);
      if (gm.digestHour !== undefined) partial.googleGmail.digestHour = parseInt(gm.digestHour, 10);
    }

    if (body.agendamentoAlertas) {
      partial.agendamentoAlertas = {};
      if (body.agendamentoAlertas.alertasApp !== undefined) {
        partial.agendamentoAlertas.alertasApp = body.agendamentoAlertas.alertasApp;
      }
      if (body.agendamentoAlertas.emailMinutos !== undefined) {
        partial.agendamentoAlertas.emailMinutos = body.agendamentoAlertas.emailMinutos;
      }
      if (body.agendamentoAlertas.whatsappMinutos !== undefined) {
        partial.agendamentoAlertas.whatsappMinutos = body.agendamentoAlertas.whatsappMinutos;
      }
    }

    if (body.whatsapp) {
      partial.whatsapp = {};
      var wa = body.whatsapp;
      if (wa.enabled !== undefined) partial.whatsapp.enabled = !!wa.enabled;
      if (wa.phone !== undefined) partial.whatsapp.phone = String(wa.phone || '').trim();
      if (wa.apiKey !== undefined) partial.whatsapp.apiKey = String(wa.apiKey || '').trim();
      if (wa.deliveryDelayMinutes !== undefined) {
        partial.whatsapp.deliveryDelayMinutes = parseInt(wa.deliveryDelayMinutes, 10);
      }
      if (wa.notifyAgendamentos !== undefined) partial.whatsapp.notifyAgendamentos = !!wa.notifyAgendamentos;
      if (wa.notifyBackup !== undefined) partial.whatsapp.notifyBackup = !!wa.notifyBackup;
      if (wa.weeklyDigest !== undefined) partial.whatsapp.weeklyDigest = !!wa.weeklyDigest;
      if (wa.digestDay !== undefined) partial.whatsapp.digestDay = parseInt(wa.digestDay, 10);
      if (wa.digestHour !== undefined) partial.whatsapp.digestHour = parseInt(wa.digestHour, 10);
      if (wa.textmebotApiKey !== undefined) {
        partial.whatsapp.textmebotApiKey = String(wa.textmebotApiKey || '').trim();
      }
    }

    var saved = settingsStore.saveSettings(partial);
    res.json(saved);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/google/status', function(req, res) {
  try {
    res.json(googleStatus.getUnifiedStatus());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/google-drive/status', function(req, res) {
  try {
    res.json(googleDrive.getStatus());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/google-drive/auth-url', function(req, res) {
  try {
    res.json({ url: googleDrive.getAuthUrl(req.app.locals.port) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/google-drive/callback', async function(req, res) {
  try {
    if (req.query.error) {
      return res.redirect('/?page=configuracoes&tab=conectar&drive=error&msg=' + encodeURIComponent(req.query.error));
    }
    if (!req.query.code) {
      return res.redirect('/?page=configuracoes&tab=conectar&drive=error&msg=code_missing');
    }
    await googleDrive.exchangeCode(req.query.code, req.app.locals.port);
    res.redirect('/?page=configuracoes&tab=conectar&drive=ok');
  } catch (err) {
    res.redirect('/?page=configuracoes&tab=conectar&drive=error&msg=' + encodeURIComponent(err.message));
  }
});

router.post('/google-drive/disconnect', function(req, res) {
  try {
    googleDrive.disconnect();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/google-calendar/status', function(req, res) {
  try {
    res.json(googleCalendar.getStatus());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/google-tasks/status', function(req, res) {
  try {
    res.json(googleTasks.getStatus());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/google-tasks/sync', async function(req, res) {
  try {
    var result = await googleTasks.syncAll();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/google-gmail/status', function(req, res) {
  try {
    res.json(googleGmail.getStatus());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/google-gmail/test', async function(req, res) {
  try {
    await emailNotifications.sendTestEmail();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/google-gmail/digest-now', async function(req, res) {
  try {
    await emailNotifications.sendWeeklyDigest();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/whatsapp/status', function(req, res) {
  try {
    res.json(whatsapp.getStatus());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/whatsapp/test', async function(req, res) {
  try {
    await emailNotifications.sendTestWhatsapp();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/whatsapp/digest-now', async function(req, res) {
  try {
    await emailNotifications.sendWeeklyDigestWhatsapp();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
