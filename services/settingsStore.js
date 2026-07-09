const fs = require('fs');
const path = require('path');
const googleOAuth = require('../config/google-oauth');

const CONFIG_DIR = path.join(__dirname, '..', 'config');
const SETTINGS_FILE = path.join(CONFIG_DIR, 'settings.json');
const TOKENS_FILE = path.join(CONFIG_DIR, 'google-drive-tokens.json');

const DEFAULT_SETTINGS = {
  googleDrive: {
    uploadOnBackup: true,
    includeUploadsOnBackup: true,
    folderId: null
  },
  googleCalendar: {
    syncEnabled: true,
    syncOnOpen: true,
    calendarId: 'primary',
    lastSyncAt: null
  },
  googleTasks: {
    syncEnabled: true,
    syncOnOpen: true,
    taskListId: null,
    lastSyncAt: null
  },
  googleGmail: {
    enabled: true,
    notifyAgendamentos: true,
    notifyBackup: true,
    weeklyDigest: true,
    digestDay: 0,
    digestHour: 8,
    lastDigestAt: null
  },
  whatsapp: {
    enabled: false,
    phone: '',
    apiKey: '',
    deliveryDelayMinutes: 5,
    notifyAgendamentos: true,
    notifyBackup: true,
    weeklyDigest: true,
    digestDay: 0,
    digestHour: 8,
    lastDigestAt: null,
    textmebotApiKey: ''
  },
  agendamentoAlertas: {
    alertasApp: [15, 10],
    emailMinutos: [60, 15],
    whatsappMinutos: [60, 15]
  },
  googleSheets: {
    exportFolderId: null
  },
  googleDocs: {
    exportFolderId: null
  },
  contasFinanceiro: {
    receitaMensal: 0,
    imposto: 0,
    contabilidade: 0,
    resumoMensalEnabled: true,
    resumoMensalDia: 20,
    resumoMensalHora: 8,
    lastResumoMensalAt: null
  }
};

var MINUTE_PRESETS = [5, 10, 15, 30, 60, 120];

function normalizeMinutesArray(arr, fallback) {
  if (!Array.isArray(arr)) return fallback.slice();
  var seen = {};
  var nums = arr.map(function(n) { return parseInt(n, 10); }).filter(function(n) {
    return !isNaN(n) && n >= 1 && n <= 1440 && !seen[n] && (seen[n] = true);
  });
  nums.sort(function(a, b) { return b - a; });
  return nums.length ? nums : fallback.slice();
}

function getAgendamentoAlertas() {
  var stored = getSettings().agendamentoAlertas || {};
  return {
    alertasApp: normalizeMinutesArray(stored.alertasApp, DEFAULT_SETTINGS.agendamentoAlertas.alertasApp),
    emailMinutos: normalizeMinutesArray(stored.emailMinutos, DEFAULT_SETTINGS.agendamentoAlertas.emailMinutos),
    whatsappMinutos: normalizeMinutesArray(stored.whatsappMinutos, DEFAULT_SETTINGS.agendamentoAlertas.whatsappMinutos)
  };
}

function getWhatsappDeliveryDelay() {
  var s = getSettings().whatsapp || {};
  var d = parseInt(s.deliveryDelayMinutes, 10);
  if (isNaN(d) || d < 0) return DEFAULT_SETTINGS.whatsapp.deliveryDelayMinutes || 5;
  return Math.min(d, 60);
}

function getMaxAlertWindowMinutes() {
  var a = getAgendamentoAlertas();
  var waDelay = getWhatsappDeliveryDelay();
  var waEffective = a.whatsappMinutos.map(function(m) { return m + waDelay; });
  var all = a.alertasApp.concat(a.emailMinutos).concat(waEffective);
  if (!all.length) return 15;
  return Math.max.apply(null, all) + 2;
}

function ensureConfigDir() {
  if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
  }
}

function readJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    return fallback;
  }
}

function writeJson(filePath, data) {
  ensureConfigDir();
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function getSettings() {
  var stored = readJson(SETTINGS_FILE, null);
  if (!stored) return JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
  return Object.assign({}, DEFAULT_SETTINGS, stored, {
    googleDrive: Object.assign({}, DEFAULT_SETTINGS.googleDrive, (stored.googleDrive || {})),
    googleCalendar: Object.assign({}, DEFAULT_SETTINGS.googleCalendar, (stored.googleCalendar || {})),
    googleTasks: Object.assign({}, DEFAULT_SETTINGS.googleTasks, (stored.googleTasks || {})),
    googleGmail: Object.assign({}, DEFAULT_SETTINGS.googleGmail, (stored.googleGmail || {})),
    whatsapp: Object.assign({}, DEFAULT_SETTINGS.whatsapp, (stored.whatsapp || {})),
    agendamentoAlertas: Object.assign({}, DEFAULT_SETTINGS.agendamentoAlertas, (stored.agendamentoAlertas || {})),
    googleSheets: Object.assign({}, DEFAULT_SETTINGS.googleSheets, (stored.googleSheets || {})),
    googleDocs: Object.assign({}, DEFAULT_SETTINGS.googleDocs, (stored.googleDocs || {})),
    contasFinanceiro: Object.assign({}, DEFAULT_SETTINGS.contasFinanceiro, (stored.contasFinanceiro || {}))
  });
}

function saveSettings(partial) {
  var current = getSettings();
  if (partial.googleDrive) {
    var gd = partial.googleDrive;
    if (gd.uploadOnBackup !== undefined) current.googleDrive.uploadOnBackup = !!gd.uploadOnBackup;
    if (gd.includeUploadsOnBackup !== undefined) {
      current.googleDrive.includeUploadsOnBackup = !!gd.includeUploadsOnBackup;
    }
  }
  if (partial.googleCalendar) {
    var gc = partial.googleCalendar;
    if (gc.syncEnabled !== undefined) current.googleCalendar.syncEnabled = !!gc.syncEnabled;
    if (gc.syncOnOpen !== undefined) current.googleCalendar.syncOnOpen = !!gc.syncOnOpen;
    if (gc.calendarId !== undefined) current.googleCalendar.calendarId = String(gc.calendarId || 'primary');
  }
  if (partial.googleTasks) {
    var gt = partial.googleTasks;
    if (gt.syncEnabled !== undefined) current.googleTasks.syncEnabled = !!gt.syncEnabled;
    if (gt.syncOnOpen !== undefined) current.googleTasks.syncOnOpen = !!gt.syncOnOpen;
    if (gt.taskListId !== undefined) current.googleTasks.taskListId = gt.taskListId || null;
  }
  if (partial.googleGmail) {
    var gm = partial.googleGmail;
    if (gm.enabled !== undefined) current.googleGmail.enabled = !!gm.enabled;
    if (gm.notifyAgendamentos !== undefined) current.googleGmail.notifyAgendamentos = !!gm.notifyAgendamentos;
    if (gm.notifyBackup !== undefined) current.googleGmail.notifyBackup = !!gm.notifyBackup;
    if (gm.weeklyDigest !== undefined) current.googleGmail.weeklyDigest = !!gm.weeklyDigest;
    if (gm.digestDay !== undefined) current.googleGmail.digestDay = Math.max(0, Math.min(6, parseInt(gm.digestDay, 10) || 0));
    if (gm.digestHour !== undefined) current.googleGmail.digestHour = Math.max(0, Math.min(23, parseInt(gm.digestHour, 10) || 8));
  }
  if (partial.whatsapp) {
    var wa = partial.whatsapp;
    if (!current.whatsapp) current.whatsapp = Object.assign({}, DEFAULT_SETTINGS.whatsapp);
    if (wa.enabled !== undefined) current.whatsapp.enabled = !!wa.enabled;
    if (wa.phone !== undefined) current.whatsapp.phone = String(wa.phone || '').trim();
    if (wa.apiKey !== undefined) current.whatsapp.apiKey = String(wa.apiKey || '').trim();
    if (wa.deliveryDelayMinutes !== undefined) {
      var delay = parseInt(wa.deliveryDelayMinutes, 10);
      current.whatsapp.deliveryDelayMinutes = isNaN(delay) ? 5 : Math.max(0, Math.min(60, delay));
    }
    if (wa.notifyAgendamentos !== undefined) current.whatsapp.notifyAgendamentos = !!wa.notifyAgendamentos;
    if (wa.notifyBackup !== undefined) current.whatsapp.notifyBackup = !!wa.notifyBackup;
    if (wa.weeklyDigest !== undefined) current.whatsapp.weeklyDigest = !!wa.weeklyDigest;
    if (wa.digestDay !== undefined) current.whatsapp.digestDay = Math.max(0, Math.min(6, parseInt(wa.digestDay, 10) || 0));
    if (wa.digestHour !== undefined) current.whatsapp.digestHour = Math.max(0, Math.min(23, parseInt(wa.digestHour, 10) || 8));
    if (wa.textmebotApiKey !== undefined) current.whatsapp.textmebotApiKey = String(wa.textmebotApiKey || '').trim();
  }
  if (partial.agendamentoAlertas) {
    var aa = partial.agendamentoAlertas;
    if (!current.agendamentoAlertas) current.agendamentoAlertas = {};
    if (aa.alertasApp !== undefined) {
      current.agendamentoAlertas.alertasApp = normalizeMinutesArray(
        aa.alertasApp,
        DEFAULT_SETTINGS.agendamentoAlertas.alertasApp
      );
    }
    if (aa.emailMinutos !== undefined) {
      current.agendamentoAlertas.emailMinutos = normalizeMinutesArray(
        aa.emailMinutos,
        DEFAULT_SETTINGS.agendamentoAlertas.emailMinutos
      );
    }
    if (aa.whatsappMinutos !== undefined) {
      current.agendamentoAlertas.whatsappMinutos = normalizeMinutesArray(
        aa.whatsappMinutos,
        DEFAULT_SETTINGS.agendamentoAlertas.whatsappMinutos
      );
    }
  }
  if (partial.contasFinanceiro) {
    var cf = partial.contasFinanceiro;
    if (!current.contasFinanceiro) current.contasFinanceiro = Object.assign({}, DEFAULT_SETTINGS.contasFinanceiro);
    if (cf.receitaMensal !== undefined) current.contasFinanceiro.receitaMensal = Math.max(0, Number(cf.receitaMensal) || 0);
    if (cf.imposto !== undefined) current.contasFinanceiro.imposto = Math.max(0, Number(cf.imposto) || 0);
    if (cf.contabilidade !== undefined) current.contasFinanceiro.contabilidade = Math.max(0, Number(cf.contabilidade) || 0);
    if (cf.resumoMensalEnabled !== undefined) current.contasFinanceiro.resumoMensalEnabled = !!cf.resumoMensalEnabled;
    if (cf.resumoMensalDia !== undefined) {
      current.contasFinanceiro.resumoMensalDia = Math.max(1, Math.min(28, parseInt(cf.resumoMensalDia, 10) || 20));
    }
    if (cf.resumoMensalHora !== undefined) {
      current.contasFinanceiro.resumoMensalHora = Math.max(0, Math.min(23, parseInt(cf.resumoMensalHora, 10) || 8));
    }
    if (cf.lastResumoMensalAt !== undefined) current.contasFinanceiro.lastResumoMensalAt = cf.lastResumoMensalAt;
  }
  writeJson(SETTINGS_FILE, current);
  return getPublicSettings();
}

function getPublicSettings() {
  var settings = getSettings();
  return {
    googleDrive: {
      uploadOnBackup: settings.googleDrive.uploadOnBackup !== false,
      includeUploadsOnBackup: settings.googleDrive.includeUploadsOnBackup !== false,
      folderId: settings.googleDrive.folderId || null
    },
    googleCalendar: {
      syncEnabled: settings.googleCalendar.syncEnabled !== false,
      syncOnOpen: settings.googleCalendar.syncOnOpen !== false,
      calendarId: settings.googleCalendar.calendarId || 'primary',
      lastSyncAt: settings.googleCalendar.lastSyncAt || null
    },
    googleTasks: {
      syncEnabled: settings.googleTasks.syncEnabled !== false,
      syncOnOpen: settings.googleTasks.syncOnOpen !== false,
      taskListId: settings.googleTasks.taskListId || null,
      lastSyncAt: settings.googleTasks.lastSyncAt || null
    },
    googleGmail: {
      enabled: settings.googleGmail.enabled !== false,
      notifyAgendamentos: settings.googleGmail.notifyAgendamentos !== false,
      notifyBackup: settings.googleGmail.notifyBackup !== false,
      weeklyDigest: settings.googleGmail.weeklyDigest !== false,
      digestDay: typeof settings.googleGmail.digestDay === 'number' ? settings.googleGmail.digestDay : 0,
      digestHour: typeof settings.googleGmail.digestHour === 'number' ? settings.googleGmail.digestHour : 8,
      lastDigestAt: settings.googleGmail.lastDigestAt || null
    },
    whatsapp: {
      enabled: settings.whatsapp.enabled !== false,
      phone: settings.whatsapp.phone || '',
      apiKey: settings.whatsapp.apiKey || '',
      deliveryDelayMinutes: getWhatsappDeliveryDelay(),
      notifyAgendamentos: settings.whatsapp.notifyAgendamentos !== false,
      notifyBackup: settings.whatsapp.notifyBackup !== false,
      weeklyDigest: settings.whatsapp.weeklyDigest !== false,
      digestDay: typeof settings.whatsapp.digestDay === 'number' ? settings.whatsapp.digestDay : 0,
      digestHour: typeof settings.whatsapp.digestHour === 'number' ? settings.whatsapp.digestHour : 8,
      lastDigestAt: settings.whatsapp.lastDigestAt || null,
      configured: !!(settings.whatsapp.phone && settings.whatsapp.apiKey),
      textmebotApiKey: settings.whatsapp.textmebotApiKey || '',
      textmebotConfigured: !!String(settings.whatsapp.textmebotApiKey || '').trim()
    },
    agendamentoAlertas: getAgendamentoAlertas()
  };
}

function getGoogleCredentials() {
  var settings = getSettings();
  return {
    clientId: googleOAuth.clientId,
    clientSecret: googleOAuth.clientSecret,
    uploadOnBackup: settings.googleDrive.uploadOnBackup !== false,
    includeUploadsOnBackup: settings.googleDrive.includeUploadsOnBackup !== false,
    folderId: settings.googleDrive.folderId || null
  };
}

function setGoogleFolderId(folderId) {
  var settings = getSettings();
  settings.googleDrive.folderId = folderId;
  writeJson(SETTINGS_FILE, settings);
}

function setLastCalendarSync() {
  var settings = getSettings();
  settings.googleCalendar.lastSyncAt = new Date().toISOString();
  writeJson(SETTINGS_FILE, settings);
}

function setLastTasksSync() {
  var settings = getSettings();
  settings.googleTasks.lastSyncAt = new Date().toISOString();
  writeJson(SETTINGS_FILE, settings);
}

function setTaskListId(taskListId) {
  var settings = getSettings();
  settings.googleTasks.taskListId = taskListId || null;
  writeJson(SETTINGS_FILE, settings);
}

function setExportFolderId(folderId) {
  var settings = getSettings();
  if (!settings.googleSheets) settings.googleSheets = {};
  settings.googleSheets.exportFolderId = folderId || null;
  writeJson(SETTINGS_FILE, settings);
}

function setDocsExportFolderId(folderId) {
  var settings = getSettings();
  if (!settings.googleDocs) settings.googleDocs = {};
  settings.googleDocs.exportFolderId = folderId || null;
  writeJson(SETTINGS_FILE, settings);
}

function setLastWeeklyDigest() {
  var settings = getSettings();
  settings.googleGmail.lastDigestAt = new Date().toISOString();
  writeJson(SETTINGS_FILE, settings);
}

function setLastWhatsappDigest() {
  var settings = getSettings();
  if (!settings.whatsapp) settings.whatsapp = Object.assign({}, DEFAULT_SETTINGS.whatsapp);
  settings.whatsapp.lastDigestAt = new Date().toISOString();
  writeJson(SETTINGS_FILE, settings);
}

function getTokens() {
  return readJson(TOKENS_FILE, null);
}

function saveTokens(tokens) {
  writeJson(TOKENS_FILE, tokens);
}

function clearTokens() {
  if (fs.existsSync(TOKENS_FILE)) {
    fs.unlinkSync(TOKENS_FILE);
  }
}

function hasValidCredentials() {
  return !!(googleOAuth.clientId && googleOAuth.clientSecret);
}

module.exports = {
  getSettings: getSettings,
  getPublicSettings: getPublicSettings,
  saveSettings: saveSettings,
  getAgendamentoAlertas: getAgendamentoAlertas,
  getWhatsappDeliveryDelay: getWhatsappDeliveryDelay,
  getMaxAlertWindowMinutes: getMaxAlertWindowMinutes,
  normalizeMinutesArray: normalizeMinutesArray,
  MINUTE_PRESETS: MINUTE_PRESETS,
  getGoogleCredentials: getGoogleCredentials,
  setGoogleFolderId: setGoogleFolderId,
  setLastCalendarSync: setLastCalendarSync,
  setLastTasksSync: setLastTasksSync,
  setTaskListId: setTaskListId,
  setExportFolderId: setExportFolderId,
  setDocsExportFolderId: setDocsExportFolderId,
  setLastWeeklyDigest: setLastWeeklyDigest,
  setLastWhatsappDigest: setLastWhatsappDigest,
  getTokens: getTokens,
  saveTokens: saveTokens,
  clearTokens: clearTokens,
  hasValidCredentials: hasValidCredentials,
  SETTINGS_FILE: SETTINGS_FILE,
  TOKENS_FILE: TOKENS_FILE
};
