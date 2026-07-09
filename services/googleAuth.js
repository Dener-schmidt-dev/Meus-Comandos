const https = require('https');
const querystring = require('querystring');
const settingsStore = require('./settingsStore');
const googleScopes = require('../config/google-scopes');

const REDIRECT_PATH = '/api/settings/google-drive/callback';
const SCOPES = googleScopes.getAllScopes();

function logGoogle(service, msg) {
  console.log('[Google ' + service + '] ' + msg);
}

function getGrantedScopeString() {
  var tokens = settingsStore.getTokens();
  if (!tokens) return '';
  return tokens.granted_scopes || tokens.scopes || '';
}

function hasScope(keyword) {
  return getGrantedScopeString().indexOf(keyword) >= 0;
}

function getRedirectUri(port) {
  return 'http://localhost:' + (port || process.env.PORT || 3000) + REDIRECT_PATH;
}

function httpsRequest(options, body) {
  return new Promise(function(resolve, reject) {
    var req = https.request(options, function(res) {
      var chunks = [];
      res.on('data', function(chunk) { chunks.push(chunk); });
      res.on('end', function() {
        var text = Buffer.concat(chunks).toString('utf8');
        var data = null;
        try {
          data = text ? JSON.parse(text) : null;
        } catch (e) {
          data = { raw: text };
        }
        if (res.statusCode >= 400) {
          var errObj = data && data.error;
          var msg = (data && (data.error_description || data.error)) || text || ('HTTP ' + res.statusCode);
          if (typeof msg === 'object') msg = msg.message || JSON.stringify(msg);
          if (errObj && errObj.message) msg = errObj.message;
          reject(new Error(msg));
          return;
        }
        resolve(data);
      });
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

function getOAuthClient(port) {
  var creds = settingsStore.getGoogleCredentials();
  if (!creds.clientId || !creds.clientSecret) {
    throw new Error('Configure o Client ID e Client Secret do Google');
  }
  return {
    clientId: creds.clientId,
    clientSecret: creds.clientSecret,
    redirectUri: getRedirectUri(port)
  };
}

function getAuthUrl(port) {
  var client = getOAuthClient(port);
  var params = querystring.stringify({
    client_id: client.clientId,
    redirect_uri: client.redirectUri,
    response_type: 'code',
    scope: SCOPES,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true'
  });
  return 'https://accounts.google.com/o/oauth2/v2/auth?' + params;
}

async function exchangeCode(code, port) {
  var client = getOAuthClient(port);
  var body = querystring.stringify({
    code: code,
    client_id: client.clientId,
    client_secret: client.clientSecret,
    redirect_uri: client.redirectUri,
    grant_type: 'authorization_code'
  });

  var data = await httpsRequest({
    hostname: 'oauth2.googleapis.com',
    path: '/token',
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Content-Length': Buffer.byteLength(body)
    }
  }, body);

  var tokens = {
    access_token: data.access_token,
    refresh_token: data.refresh_token || (settingsStore.getTokens() || {}).refresh_token,
    expiry_date: Date.now() + ((data.expires_in || 3600) * 1000),
    token_type: data.token_type || 'Bearer',
    scopes: SCOPES,
    granted_scopes: data.scope || SCOPES
  };

  var profile = await fetchUserInfo(tokens.access_token);
  tokens.email = profile.email || '';
  delete tokens.tokenInvalid;
  delete tokens.tokenInvalidReason;
  settingsStore.saveTokens(tokens);
  logGoogle('OAuth', 'Conta conectada: ' + (tokens.email || 'sem email'));
  return tokens;
}

async function fetchUserEmail(accessToken) {
  try {
    var about = await googleApiRequest(accessToken, {
      hostname: 'www.googleapis.com',
      path: '/drive/v3/about?fields=user',
      method: 'GET'
    });
    return (about.user && about.user.emailAddress) || '';
  } catch (err) {
    return '';
  }
}

async function fetchUserInfo(accessToken) {
  var email = await fetchUserEmail(accessToken);
  return { email: email };
}

async function refreshAccessToken() {
  var tokens = settingsStore.getTokens();
  var creds = settingsStore.getGoogleCredentials();
  if (!tokens || !tokens.refresh_token) {
    throw new Error('Google não conectado');
  }

  var body = querystring.stringify({
    client_id: creds.clientId,
    client_secret: creds.clientSecret,
    refresh_token: tokens.refresh_token,
    grant_type: 'refresh_token'
  });

  try {
    var data = await httpsRequest({
      hostname: 'oauth2.googleapis.com',
      path: '/token',
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(body)
      }
    }, body);

    tokens.access_token = data.access_token;
    tokens.expiry_date = Date.now() + ((data.expires_in || 3600) * 1000);
    if (data.scope) tokens.granted_scopes = data.scope;
    delete tokens.tokenInvalid;
    delete tokens.tokenInvalidReason;
    settingsStore.saveTokens(tokens);
    return tokens;
  } catch (err) {
    var msg = err.message || '';
    if (/expired|revoked|invalid_grant/i.test(msg)) {
      tokens.tokenInvalid = true;
      tokens.tokenInvalidReason = msg;
      settingsStore.saveTokens(tokens);
    }
    throw err;
  }
}

async function getValidAccessToken() {
  var tokens = settingsStore.getTokens();
  if (!tokens || !tokens.refresh_token) {
    throw new Error('Google não conectado');
  }
  if (!tokens.access_token || !tokens.expiry_date || tokens.expiry_date < Date.now() + 60000) {
    tokens = await refreshAccessToken();
  }
  return tokens.access_token;
}

function googleApiRequest(accessToken, options, body) {
  options.headers = Object.assign({}, options.headers, {
    Authorization: 'Bearer ' + accessToken
  });
  return httpsRequest(options, body);
}

function isConnected() {
  var tokens = settingsStore.getTokens();
  return !!(tokens && tokens.refresh_token);
}

function getConnectionStatus() {
  var tokens = settingsStore.getTokens();
  return {
    configured: true,
    connected: !!(tokens && tokens.refresh_token),
    tokenInvalid: !!(tokens && tokens.tokenInvalid),
    tokenInvalidReason: tokens && tokens.tokenInvalidReason ? tokens.tokenInvalidReason : '',
    email: tokens && tokens.email ? tokens.email : '',
    redirectUri: getRedirectUri(),
    grantedScopes: getGrantedScopeString(),
    hasDriveScope: hasScope('drive'),
    hasCalendarScope: hasScope('calendar'),
    hasTasksScope: hasScope('tasks'),
    hasGmailScope: hasScope('gmail'),
    hasSheetsScope: hasScope('spreadsheets'),
    hasDocsScope: hasScope('documents')
  };
}

function disconnect() {
  settingsStore.clearTokens();
}

module.exports = {
  getAuthUrl: getAuthUrl,
  exchangeCode: exchangeCode,
  getValidAccessToken: getValidAccessToken,
  googleApiRequest: googleApiRequest,
  isConnected: isConnected,
  getConnectionStatus: getConnectionStatus,
  disconnect: disconnect,
  getRedirectUri: getRedirectUri,
  logGoogle: logGoogle,
  hasScope: hasScope,
  getGrantedScopeString: getGrantedScopeString,
  fetchUserEmail: fetchUserEmail,
  REDIRECT_PATH: REDIRECT_PATH,
  SCOPES: SCOPES
};
