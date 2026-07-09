const settingsStore = require('./settingsStore');
const googleAuth = require('./googleAuth');
const googleScopes = require('../config/google-scopes');

function getScopeString(tokens) {
  if (!tokens) return '';
  return tokens.granted_scopes || tokens.scopes || '';
}

function getIntegrations(tokens, settings) {
  var scopeStr = getScopeString(tokens);
  var connected = !!(tokens && tokens.refresh_token);

  return googleScopes.INTEGRATIONS.map(function(def) {
    var scopeOk = connected && googleScopes.hasScopeInString(scopeStr, def.scopeKey);
    var active = false;

    if (def.id === 'drive') {
      active = connected && scopeOk && settings.googleDrive.uploadOnBackup !== false;
    } else if (def.id === 'calendar') {
      active = connected && scopeOk && settings.googleCalendar.syncEnabled !== false;
    } else if (def.id === 'tasks') {
      active = connected && scopeOk && settings.googleTasks && settings.googleTasks.syncEnabled !== false;
    } else if (def.id === 'gmail') {
      var gm = settings.googleGmail || {};
      active = connected && scopeOk && gm.enabled !== false &&
        (gm.notifyAgendamentos !== false || gm.notifyBackup !== false || gm.weeklyDigest !== false);
    } else if (def.id === 'sheets') {
      active = connected && scopeOk;
    } else if (def.id === 'docs') {
      active = connected && scopeOk;
    }

    return {
      id: def.id,
      label: def.label,
      scopeOk: scopeOk,
      active: active,
      needsScope: connected && !scopeOk
    };
  });
}

function getUnifiedStatus() {
  var tokens = settingsStore.getTokens();
  var settings = settingsStore.getSettings();
  var connected = googleAuth.isConnected();
  var integrations = getIntegrations(tokens, settings);
  var tokenInvalid = !!(tokens && tokens.tokenInvalid);
  var needsReconnect = tokenInvalid || integrations.some(function(i) { return i.needsScope; });

  return {
    connected: connected,
    configured: true,
    tokenInvalid: tokenInvalid,
    tokenInvalidReason: tokens && tokens.tokenInvalidReason ? tokens.tokenInvalidReason : '',
    email: tokens && tokens.email ? tokens.email : '',
    redirectUri: googleAuth.getRedirectUri(),
    grantedScopes: getScopeString(tokens),
    integrations: integrations,
    needsReconnect: needsReconnect,
    googleDrive: {
      uploadOnBackup: settings.googleDrive.uploadOnBackup !== false,
      includeUploadsOnBackup: settings.googleDrive.includeUploadsOnBackup !== false,
      folderId: settings.googleDrive.folderId || null
    },
    googleCalendar: {
      syncEnabled: settings.googleCalendar.syncEnabled !== false,
      syncOnOpen: settings.googleCalendar.syncOnOpen !== false,
      lastSyncAt: settings.googleCalendar.lastSyncAt || null
    },
    googleTasks: {
      syncEnabled: settings.googleTasks.syncEnabled !== false,
      syncOnOpen: settings.googleTasks.syncOnOpen !== false,
      lastSyncAt: settings.googleTasks.lastSyncAt || null,
      taskListId: settings.googleTasks.taskListId || null
    },
    googleGmail: {
      enabled: settings.googleGmail.enabled !== false,
      notifyAgendamentos: settings.googleGmail.notifyAgendamentos !== false,
      notifyBackup: settings.googleGmail.notifyBackup !== false,
      weeklyDigest: settings.googleGmail.weeklyDigest !== false,
      digestDay: typeof settings.googleGmail.digestDay === 'number' ? settings.googleGmail.digestDay : 0,
      digestHour: typeof settings.googleGmail.digestHour === 'number' ? settings.googleGmail.digestHour : 8,
      lastDigestAt: settings.googleGmail.lastDigestAt || null,
      email: tokens && tokens.email ? tokens.email : ''
    }
  };
}

module.exports = {
  getUnifiedStatus: getUnifiedStatus,
  getIntegrations: getIntegrations
};
