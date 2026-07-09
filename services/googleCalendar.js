const fs = require('fs');
const querystring = require('querystring');
const Agendamento = require('../models/Agendamento');
const AgendamentoRecorrente = require('../models/AgendamentoRecorrente');
const settingsStore = require('./settingsStore');
const googleAuth = require('./googleAuth');
const tipoService = require('./agendamentoTipos');

const TIMEZONE = 'America/Sao_Paulo';
const MC_SOURCE = 'meus-comandos';
const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

function pad(n) {
  return n < 10 ? '0' + n : '' + n;
}

function toLocalIso(dt) {
  var d = new Date(dt);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
    'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':00';
}

function addHours(dt, hours) {
  return new Date(new Date(dt).getTime() + hours * 60 * 60 * 1000);
}

function parseGoogleDateTime(event) {
  if (event.start && event.start.dateTime) {
    return new Date(event.start.dateTime);
  }
  if (event.start && event.start.date) {
    var p = event.start.date.split('-');
    return new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10), 9, 0, 0, 0);
  }
  return null;
}

function isOurGoogleEvent(event) {
  return !!(event.extendedProperties &&
    event.extendedProperties.private &&
    event.extendedProperties.private.mcSource === MC_SOURCE);
}

function getCalendarId() {
  var settings = settingsStore.getSettings();
  return (settings.googleCalendar && settings.googleCalendar.calendarId) || 'primary';
}

function isSyncEnabled() {
  var settings = settingsStore.getSettings();
  return settings.googleCalendar && settings.googleCalendar.syncEnabled !== false;
}

async function calendarRequest(path, method, body) {
  var token = await googleAuth.getValidAccessToken();
  var payload = body ? JSON.stringify(body) : null;
  return googleAuth.googleApiRequest(token, {
    hostname: 'www.googleapis.com',
    path: path,
    method: method,
    headers: payload ? {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(payload)
    } : undefined
  }, payload);
}

function buildEventBody(item, localId, extra) {
  var start = new Date(item.dataHora || item.start || item.dataInicio);
  var end = addHours(start, 1);
  var body = {
    summary: item.titulo,
    description: item.descricao || '',
    start: { dateTime: toLocalIso(start), timeZone: TIMEZONE },
    end: { dateTime: toLocalIso(end), timeZone: TIMEZONE },
    extendedProperties: {
      private: {
        mcSource: MC_SOURCE,
        mcLocalId: String(localId),
        mcTipo: item.tipo || 'outro'
      }
    }
  };
  if (extra) Object.assign(body, extra);
  return body;
}

async function listGoogleEvents(timeMin, timeMax) {
  var calendarId = encodeURIComponent(getCalendarId());
  var params = querystring.stringify({
    timeMin: timeMin.toISOString(),
    timeMax: timeMax.toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '500',
    fields: 'items(id,summary,description,start,end,updated,extendedProperties,recurringEventId,status)'
  });
  var data = await calendarRequest('/calendar/v3/calendars/' + calendarId + '/events?' + params, 'GET');
  return (data.items || []).filter(function(ev) { return ev.status !== 'cancelled'; });
}

async function createGoogleEvent(body) {
  var calendarId = encodeURIComponent(getCalendarId());
  return calendarRequest('/calendar/v3/calendars/' + calendarId + '/events', 'POST', body);
}

async function updateGoogleEvent(eventId, body) {
  var calendarId = encodeURIComponent(getCalendarId());
  return calendarRequest('/calendar/v3/calendars/' + calendarId + '/events/' + encodeURIComponent(eventId), 'PUT', body);
}

async function deleteGoogleEvent(eventId) {
  if (!eventId) return;
  try {
    var calendarId = encodeURIComponent(getCalendarId());
    await calendarRequest('/calendar/v3/calendars/' + calendarId + '/events/' + encodeURIComponent(eventId), 'DELETE');
  } catch (err) {
    if (err.message && err.message.indexOf('404') >= 0) return;
    throw err;
  }
}

function diasToRrule(dias) {
  var days = (dias || []).slice().sort().map(function(d) { return BYDAY[d]; }).filter(Boolean);
  if (!days.length) return null;
  return 'RRULE:FREQ=WEEKLY;BYDAY=' + days.join(',');
}

async function pushRecurringRule(rule) {
  if (!googleAuth.isConnected() || !isSyncEnabled()) return null;

  var horaParts = (rule.hora || '09:00').split(':');
  var h = parseInt(horaParts[0], 10) || 9;
  var m = parseInt(horaParts[1], 10) || 0;
  var start = new Date(rule.dataInicio || new Date());
  start.setHours(h, m, 0, 0);
  var end = new Date(start.getTime() + 60 * 60 * 1000);
  var rrule = diasToRrule(rule.diasSemana);
  if (!rrule) return null;

  var body = {
    summary: rule.titulo,
    description: (rule.descricao || '') + '\n\n[Rotina Meus Comandos]',
    start: { dateTime: toLocalIso(start), timeZone: TIMEZONE },
    end: { dateTime: toLocalIso(end), timeZone: TIMEZONE },
    recurrence: [rrule],
    extendedProperties: {
      private: {
        mcSource: MC_SOURCE,
        mcLocalId: 'rec:' + rule._id,
        mcTipo: rule.tipo || 'outro',
        mcRecurring: '1'
      }
    }
  };

  if (rule.dataFim) {
    var until = new Date(rule.dataFim);
    until.setHours(23, 59, 59, 999);
    body.recurrence[0] += ';UNTIL=' + until.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  }

  var result;
  if (rule.googleEventId) {
    result = await updateGoogleEvent(rule.googleEventId, body);
  } else {
    result = await createGoogleEvent(body);
    await AgendamentoRecorrente.findByIdAndUpdate(rule._id, { googleEventId: result.id });
  }
  return result;
}

async function pushSingleAgendamento(ag) {
  if (!googleAuth.isConnected() || !isSyncEnabled()) return null;
  if (!ag || !ag._id) return null;

  var body = buildEventBody(ag, ag._id);
  var result;
  if (ag.googleEventId) {
    result = await updateGoogleEvent(ag.googleEventId, body);
  } else {
    result = await createGoogleEvent(body);
    await Agendamento.findByIdAndUpdate(ag._id, {
      googleEventId: result.id,
      origem: ag.origem || 'local'
    });
  }
  return result;
}

async function removeSingleAgendamento(ag) {
  if (!ag || !ag.googleEventId) return;
  await deleteGoogleEvent(ag.googleEventId);
}

async function removeRecurringRule(rule) {
  if (!rule || !rule.googleEventId) return;
  await deleteGoogleEvent(rule.googleEventId);
}

async function importGoogleEvent(event) {
  if (isOurGoogleEvent(event)) return null;

  var dataHora = parseGoogleDateTime(event);
  if (!dataHora || isNaN(dataHora.getTime())) return null;

  var googleUpdated = event.updated ? new Date(event.updated) : new Date();
  var existing = await Agendamento.findOne({ googleEventId: event.id });

  if (existing) {
    if (existing.origem === 'google' && googleUpdated > new Date(existing.updatedAt)) {
      existing.titulo = event.summary || existing.titulo;
      existing.descricao = event.description || '';
      existing.dataHora = dataHora;
      existing.googleUpdated = googleUpdated;
      await existing.save();
      return { action: 'updated', id: existing._id };
    }
    return null;
  }

  var created = await Agendamento.create({
    titulo: event.summary || 'Evento Google',
    descricao: event.description || '',
    dataHora: dataHora,
    tipo: 'outro',
    origem: 'google',
    googleEventId: event.id,
    googleUpdated: googleUpdated
  });
  return { action: 'imported', id: created._id };
}

async function syncRange(inicio, fim) {
  if (!googleAuth.isConnected()) {
    return { skipped: true, reason: 'not_connected' };
  }
  if (!isSyncEnabled()) {
    return { skipped: true, reason: 'disabled' };
  }

  var stats = { imported: 0, updated: 0, exported: 0, pushedUpdates: 0, recurring: 0, errors: [] };

  try {
    var googleEvents = await listGoogleEvents(inicio, fim);
    for (var i = 0; i < googleEvents.length; i++) {
      try {
        var res = await importGoogleEvent(googleEvents[i]);
        if (res && res.action === 'imported') stats.imported++;
        if (res && res.action === 'updated') stats.updated++;
      } catch (err) {
        stats.errors.push('import: ' + err.message);
      }
    }

    var locais = await Agendamento.find({
      dataHora: { $gte: inicio, $lte: fim },
      origem: { $ne: 'google' }
    });

    for (var j = 0; j < locais.length; j++) {
      try {
        await pushSingleAgendamento(locais[j].toObject ? locais[j].toObject() : locais[j]);
        if (locais[j].googleEventId) stats.pushedUpdates++;
        else stats.exported++;
      } catch (err) {
        stats.errors.push('export: ' + err.message);
      }
    }

    var locaisGoogleEditados = await Agendamento.find({
      dataHora: { $gte: inicio, $lte: fim },
      origem: 'google'
    });
    for (var k = 0; k < locaisGoogleEditados.length; k++) {
      try {
        var ag = locaisGoogleEditados[k];
        if (new Date(ag.updatedAt) > (ag.googleUpdated || 0)) {
          await pushSingleAgendamento(ag.toObject());
          ag.googleUpdated = new Date();
          await ag.save();
          stats.pushedUpdates++;
        }
      } catch (err) {
        stats.errors.push('push-google: ' + err.message);
      }
    }

    var rotinas = await AgendamentoRecorrente.find({ ativo: true });
    for (var r = 0; r < rotinas.length; r++) {
      try {
        await pushRecurringRule(rotinas[r].toObject());
        stats.recurring++;
      } catch (err) {
        stats.errors.push('recurring: ' + err.message);
      }
    }

    settingsStore.setLastCalendarSync();
    return { skipped: false, stats: stats };
  } catch (err) {
    return { skipped: false, error: err.message, stats: stats };
  }
}

async function syncMonth(mes, ano) {
  var inicio = new Date(ano, mes - 1, 1, 0, 0, 0, 0);
  var fim = new Date(ano, mes, 0, 23, 59, 59, 999);
  inicio.setDate(inicio.getDate() - 7);
  fim.setDate(fim.getDate() + 7);
  return syncRange(inicio, fim);
}

function getStatus() {
  var settings = settingsStore.getSettings();
  var conn = googleAuth.getConnectionStatus();
  return {
    connected: conn.connected,
    email: conn.email,
    syncEnabled: settings.googleCalendar ? settings.googleCalendar.syncEnabled !== false : true,
    syncOnOpen: settings.googleCalendar ? settings.googleCalendar.syncOnOpen !== false : true,
    calendarId: getCalendarId(),
    lastSyncAt: settings.googleCalendar ? settings.googleCalendar.lastSyncAt : null,
    needsReconnect: conn.connected && !conn.hasCalendarScope
  };
}

module.exports = {
  syncRange: syncRange,
  syncMonth: syncMonth,
  pushSingleAgendamento: pushSingleAgendamento,
  pushRecurringRule: pushRecurringRule,
  removeSingleAgendamento: removeSingleAgendamento,
  removeRecurringRule: removeRecurringRule,
  getStatus: getStatus,
  isSyncEnabled: isSyncEnabled
};
