var INTEGRATIONS = [
  {
    id: 'drive',
    label: 'Drive',
    scope: 'https://www.googleapis.com/auth/drive.file',
    scopeKey: 'drive'
  },
  {
    id: 'calendar',
    label: 'Agenda',
    scope: 'https://www.googleapis.com/auth/calendar.events',
    scopeKey: 'calendar'
  },
  {
    id: 'tasks',
    label: 'Tasks',
    scope: 'https://www.googleapis.com/auth/tasks',
    scopeKey: 'tasks'
  },
  {
    id: 'gmail',
    label: 'Gmail',
    scope: 'https://www.googleapis.com/auth/gmail.send',
    scopeKey: 'gmail'
  },
  {
    id: 'sheets',
    label: 'Sheets',
    scope: 'https://www.googleapis.com/auth/spreadsheets',
    scopeKey: 'spreadsheets'
  },
  {
    id: 'docs',
    label: 'Docs',
    scope: 'https://www.googleapis.com/auth/documents',
    scopeKey: 'documents'
  }
];

function getAllScopes() {
  return INTEGRATIONS.map(function(i) { return i.scope; }).join(' ');
}

function hasScopeInString(scopeString, scopeKey) {
  if (!scopeString) return false;
  return scopeString.indexOf(scopeKey) >= 0;
}

module.exports = {
  INTEGRATIONS: INTEGRATIONS,
  getAllScopes: getAllScopes,
  hasScopeInString: hasScopeInString
};
