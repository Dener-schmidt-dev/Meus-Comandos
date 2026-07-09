const querystring = require('querystring');
const Tarefa = require('../models/Tarefa');
const TarefaTipo = require('../models/TarefaTipo');
const settingsStore = require('./settingsStore');
const googleAuth = require('./googleAuth');

const MC_MARKER = '[mc:meus-comandos';
const TASK_LIST_TITLE = 'Meus Comandos';

function log(msg) {
  console.log('[Google Tasks] ' + msg);
}

function warn(msg) {
  console.warn('[Google Tasks] ' + msg);
}

function isSyncEnabled() {
  var settings = settingsStore.getSettings();
  return settings.googleTasks && settings.googleTasks.syncEnabled !== false;
}

function hasTasksScope() {
  return googleAuth.hasScope('tasks');
}

function isOurTask(task) {
  return (task.notes || '').indexOf(MC_MARKER) >= 0;
}

function buildNotes(tarefa) {
  var desc = (tarefa.descricao || '').trim();
  var marker = MC_MARKER + ' id=' + tarefa._id + ']';
  return desc ? marker + '\n' + desc : marker;
}

function parseNotesDescription(notes) {
  if (!notes) return '';
  return notes.replace(/\[mc:meus-comandos[^\]]*\]\n?/, '').trim();
}

function toDueRfc(date) {
  var d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function parseDueDate(due) {
  if (!due) return new Date();
  var d = new Date(due);
  return isNaN(d.getTime()) ? new Date() : d;
}

async function tasksRequest(path, method, body) {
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

async function listTaskLists() {
  var data = await tasksRequest('/tasks/v1/users/@me/lists', 'GET');
  return data.items || [];
}

async function ensureTaskList() {
  var settings = settingsStore.getSettings();
  if (settings.googleTasks && settings.googleTasks.taskListId) {
    return settings.googleTasks.taskListId;
  }

  var lists = await listTaskLists();
  var found = lists.find(function(l) { return l.title === TASK_LIST_TITLE; });
  if (found) {
    settingsStore.setTaskListId(found.id);
    return found.id;
  }

  var created = await tasksRequest('/tasks/v1/users/@me/lists', 'POST', {
    title: TASK_LIST_TITLE
  });
  settingsStore.setTaskListId(created.id);
  log('Lista criada: ' + TASK_LIST_TITLE);
  return created.id;
}

async function listGoogleTasks(listId) {
  var items = [];
  var pageToken = null;

  do {
    var params = {
      showCompleted: 'true',
      showHidden: 'true',
      maxResults: '100',
      fields: 'items(id,title,notes,due,status,completed,updated,deleted),nextPageToken'
    };
    if (pageToken) params.pageToken = pageToken;

    var data = await tasksRequest(
      '/tasks/v1/lists/' + encodeURIComponent(listId) + '/tasks?' + querystring.stringify(params),
      'GET'
    );
    items = items.concat(data.items || []);
    pageToken = data.nextPageToken;
  } while (pageToken);

  return items.filter(function(t) { return t.deleted !== true; });
}

async function getDefaultTipoId() {
  var tipo = await TarefaTipo.findOne().sort({ createdAt: 1 });
  if (!tipo) {
    throw new Error('Cadastre ao menos um tipo de tarefa antes de sincronizar com o Google');
  }
  return tipo._id;
}

function buildTaskBody(tarefa) {
  var body = {
    title: tarefa.titulo,
    notes: buildNotes(tarefa),
    due: toDueRfc(tarefa.data),
    status: tarefa.concluida ? 'completed' : 'needsAction'
  };
  if (tarefa.concluida) {
    body.completed = (tarefa.concluidaEm || new Date()).toISOString();
  }
  return body;
}

async function pushSingleTarefa(tarefa) {
  if (!googleAuth.isConnected() || !isSyncEnabled() || !hasTasksScope()) return null;
  if (!tarefa || !tarefa._id) return null;

  var listId = await ensureTaskList();
  var body = buildTaskBody(tarefa);
  var result;

  if (tarefa.googleTaskId) {
    result = await tasksRequest(
      '/tasks/v1/lists/' + encodeURIComponent(listId) + '/tasks/' + encodeURIComponent(tarefa.googleTaskId),
      'PUT',
      body
    );
  } else {
    result = await tasksRequest(
      '/tasks/v1/lists/' + encodeURIComponent(listId) + '/tasks',
      'POST',
      body
    );
    await Tarefa.findByIdAndUpdate(tarefa._id, {
      googleTaskId: result.id,
      googleTaskListId: listId
    });
  }
  return result;
}

async function removeSingleTarefa(tarefa) {
  if (!tarefa || !tarefa.googleTaskId) return;
  var listId = tarefa.googleTaskListId || (settingsStore.getSettings().googleTasks || {}).taskListId;
  if (!listId) return;
  try {
    await tasksRequest(
      '/tasks/v1/lists/' + encodeURIComponent(listId) + '/tasks/' + encodeURIComponent(tarefa.googleTaskId),
      'DELETE'
    );
  } catch (err) {
    if (err.message && err.message.indexOf('404') >= 0) return;
    throw err;
  }
}

async function importGoogleTask(task, listId, defaultTipoId) {
  if (isOurTask(task)) return null;

  var data = parseDueDate(task.due);
  var concluida = task.status === 'completed';
  var googleUpdated = task.updated ? new Date(task.updated) : new Date();
  var existing = await Tarefa.findOne({ googleTaskId: task.id });

  if (existing) {
    if (existing.origem === 'google' && googleUpdated > new Date(existing.updatedAt)) {
      existing.titulo = task.title || existing.titulo;
      existing.descricao = parseNotesDescription(task.notes);
      existing.data = data;
      existing.concluida = concluida;
      existing.concluidaEm = concluida && task.completed ? new Date(task.completed) : null;
      existing.status = concluida ? 'concluido' : (existing.status === 'em_andamento' ? 'em_andamento' : 'a_fazer');
      existing.googleUpdated = googleUpdated;
      await existing.save();
      return { action: 'updated', id: existing._id };
    }
    return null;
  }

  var created = await Tarefa.create({
    titulo: task.title || 'Tarefa Google',
    descricao: parseNotesDescription(task.notes),
    tipo: defaultTipoId,
    data: data,
    concluida: concluida,
    concluidaEm: concluida && task.completed ? new Date(task.completed) : null,
    status: concluida ? 'concluido' : 'a_fazer',
    origem: 'google',
    googleTaskId: task.id,
    googleTaskListId: listId,
    googleUpdated: googleUpdated
  });
  return { action: 'imported', id: created._id };
}

async function syncAll() {
  if (!googleAuth.isConnected()) {
    return { skipped: true, reason: 'not_connected' };
  }
  if (!isSyncEnabled()) {
    return { skipped: true, reason: 'disabled' };
  }
  if (!hasTasksScope()) {
    return { skipped: true, reason: 'missing_scope' };
  }

  var stats = { imported: 0, updated: 0, exported: 0, pushedUpdates: 0, errors: [] };

  try {
    var listId = await ensureTaskList();
    var defaultTipoId = await getDefaultTipoId();
    var googleTasks = await listGoogleTasks(listId);

    for (var i = 0; i < googleTasks.length; i++) {
      try {
        var res = await importGoogleTask(googleTasks[i], listId, defaultTipoId);
        if (res && res.action === 'imported') stats.imported++;
        if (res && res.action === 'updated') stats.updated++;
      } catch (err) {
        stats.errors.push('import: ' + err.message);
      }
    }

    var locais = await Tarefa.find({ origem: { $ne: 'google' } });
    for (var j = 0; j < locais.length; j++) {
      try {
        var t = locais[j];
        var hadId = !!t.googleTaskId;
        await pushSingleTarefa(t.toObject ? t.toObject() : t);
        if (hadId) stats.pushedUpdates++;
        else stats.exported++;
      } catch (err) {
        stats.errors.push('export: ' + err.message);
      }
    }

    var googleLocal = await Tarefa.find({ origem: 'google' });
    for (var k = 0; k < googleLocal.length; k++) {
      try {
        var gt = googleLocal[k];
        if (new Date(gt.updatedAt) > (gt.googleUpdated || 0)) {
          await pushSingleTarefa(gt.toObject());
          gt.googleUpdated = new Date();
          await gt.save();
          stats.pushedUpdates++;
        }
      } catch (err) {
        stats.errors.push('push: ' + err.message);
      }
    }

    // Re-fetch remote state after pushes so conflict resolution uses fresh data
    googleTasks = await listGoogleTasks(listId);
    var googleById = {};
    googleTasks.forEach(function(t) { googleById[t.id] = t; });

    var linked = await Tarefa.find({ googleTaskId: { $ne: null } });
    for (var m = 0; m < linked.length; m++) {
      var local = linked[m];
      var remote = googleById[local.googleTaskId];
      if (!remote) continue;
      var remoteDone = remote.status === 'completed';
      if (remoteDone === local.concluida) continue;

      var remoteUpdated = remote.updated ? new Date(remote.updated) : new Date(0);
      var localUpdated = new Date(local.updatedAt);

      // Most recent change wins — avoids reverting a completion just pushed locally
      if (localUpdated >= remoteUpdated) {
        try {
          await pushSingleTarefa(local.toObject());
          stats.pushedUpdates++;
        } catch (err) {
          stats.errors.push('reconcile: ' + err.message);
        }
      } else {
        local.concluida = remoteDone;
        local.concluidaEm = remoteDone && remote.completed ? new Date(remote.completed) : null;
        local.status = remoteDone ? 'concluido' : (local.status === 'em_andamento' ? 'em_andamento' : 'a_fazer');
        await local.save();
        stats.updated++;
      }
    }

    settingsStore.setLastTasksSync();
    log('Sync concluído — importados: ' + stats.imported + ', exportados: ' + stats.exported);
    return { skipped: false, stats: stats };
  } catch (err) {
    warn(err.message);
    return { skipped: false, error: err.message, stats: stats };
  }
}

function getStatus() {
  var settings = settingsStore.getSettings();
  var tokens = settingsStore.getTokens();
  return {
    connected: googleAuth.isConnected(),
    hasScope: hasTasksScope(),
    syncEnabled: settings.googleTasks.syncEnabled !== false,
    syncOnOpen: settings.googleTasks.syncOnOpen !== false,
    lastSyncAt: settings.googleTasks.lastSyncAt || null,
    taskListId: settings.googleTasks.taskListId || null,
    needsReconnect: googleAuth.isConnected() && !hasTasksScope()
  };
}

module.exports = {
  syncAll: syncAll,
  pushSingleTarefa: pushSingleTarefa,
  removeSingleTarefa: removeSingleTarefa,
  getStatus: getStatus,
  isSyncEnabled: isSyncEnabled,
  hasTasksScope: hasTasksScope
};
