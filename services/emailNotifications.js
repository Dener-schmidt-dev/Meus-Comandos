const fs = require('fs');
const path = require('path');
const Agendamento = require('../models/Agendamento');
const AgendamentoRecorrente = require('../models/AgendamentoRecorrente');
const Tarefa = require('../models/Tarefa');
const recorrenciaService = require('./agendamentoRecorrencia');
const settingsStore = require('./settingsStore');
const googleGmail = require('./googleGmail');
const googleAuth = require('./googleAuth');
const whatsapp = require('./whatsapp');
const emailTemplates = require('./emailTemplates');
const whatsappTemplates = require('./whatsappTemplates');
const Conta = require('../models/Conta');
const contasFinanceiro = require('./contasFinanceiro');

const STATE_FILE = path.join(__dirname, '..', 'config', 'email-notifications-state.json');

function readState() {
  try {
    if (!fs.existsSync(STATE_FILE)) {
      return { sentReminders: {}, lastDigestWeek: null, lastWhatsappDigestWeek: null };
    }
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch (err) {
    return { sentReminders: {}, lastDigestWeek: null, lastWhatsappDigestWeek: null };
  }
}

function writeState(state) {
  var dir = path.dirname(STATE_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
}

function getGmailSettings() {
  return settingsStore.getSettings().googleGmail || {};
}

function getWhatsappSettings() {
  return settingsStore.getSettings().whatsapp || {};
}

function isWhatsappReady() {
  var s = getWhatsappSettings();
  return whatsapp.isConfigured() && s.enabled !== false;
}

function isGmailReady() {
  var s = getGmailSettings();
  return googleAuth.isConnected() && googleGmail.hasGmailScope() && s.enabled !== false;
}

function reminderKey(channel, evento, minutes) {
  var when = new Date(evento.dataHora).toISOString();
  return channel + ':' + String(evento._id) + '_' + when + '_' + minutes;
}

function wasReminderSent(key) {
  var state = readState();
  if (state.sentReminders[key]) return true;
  if (key.indexOf('email:') === 0) {
    return !!state.sentReminders[key.slice('email:'.length)];
  }
  return false;
}

function markReminderSent(key) {
  var state = readState();
  state.sentReminders[key] = new Date().toISOString();
  var keys = Object.keys(state.sentReminders);
  if (keys.length > 300) {
    keys.sort();
    keys.slice(0, keys.length - 200).forEach(function(k) {
      delete state.sentReminders[k];
    });
  }
  writeState(state);
}

function getISOWeek(date) {
  var d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  var dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  var yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  var week = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return d.getUTCFullYear() + '-W' + String(week).padStart(2, '0');
}

function formatDateTime(iso) {
  return new Date(iso).toLocaleString('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

async function loadExpanded(inicio, fim) {
  var rules = await AgendamentoRecorrente.find({ ativo: true }).lean();
  return recorrenciaService.expandRecorrencias(rules, inicio, fim);
}

async function loadUpcomingEvents(limit) {
  var agora = new Date();
  agora.setSeconds(0, 0);
  var fim = new Date(agora);
  fim.setDate(fim.getDate() + 7);

  var unicos = await Agendamento.find({
    dataHora: { $gte: agora, $lte: fim }
  }).sort({ dataHora: 1 }).limit(limit || 10).lean();

  var recorrentes = await loadExpanded(agora, fim);
  recorrentes = recorrentes.filter(function(item) {
    return new Date(item.dataHora) >= agora;
  });

  return recorrenciaService.mergeAgendamentos(
    unicos.map(function(a) { return Object.assign({}, a, { recorrente: false }); }),
    recorrentes
  ).slice(0, limit || 10);
}

async function loadReminderCandidates() {
  var agora = new Date();
  var windowMin = settingsStore.getMaxAlertWindowMinutes();
  var limite = new Date(agora.getTime() + windowMin * 60 * 1000);

  var unicos = await Agendamento.find({
    dataHora: { $gte: agora, $lte: limite }
  }).sort({ dataHora: 1 }).lean();

  var inicioDia = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate(), 0, 0, 0, 0);
  var fimDia = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate(), 23, 59, 59, 999);
  var recorrentes = await loadExpanded(inicioDia, fimDia);
  recorrentes = recorrentes.filter(function(item) {
    var t = new Date(item.dataHora).getTime();
    return t >= agora.getTime() && t <= limite.getTime();
  });

  return recorrenciaService.mergeAgendamentos(
    unicos.map(function(a) { return Object.assign({}, a, { recorrente: false }); }),
    recorrentes
  );
}

async function sendAgendamentoReminderEmail(evento, minutes) {
  var mail = emailTemplates.buildAgendamentoReminder(evento, minutes, formatDateTime);
  await googleGmail.sendEmail({ subject: mail.subject, html: mail.html });
}

async function sendAgendamentoReminderWhatsapp(evento, minutes) {
  var text = whatsappTemplates.buildAgendamentoReminder(evento, minutes, formatDateTime);
  await whatsapp.sendMessage(text);
}

async function runChannelReminders(events, channel, minuteList, sendFn, logFn, delayMinutes) {
  if (!minuteList.length) return;
  delayMinutes = delayMinutes || 0;
  var now = Date.now();
  for (var i = 0; i < events.length; i++) {
    var ev = events[i];
    var diffMs = new Date(ev.dataHora).getTime() - now;
    if (diffMs <= 0) continue;
    for (var j = 0; j < minuteList.length; j++) {
      var target = minuteList[j];
      var effectiveTarget = target + delayMinutes;
      var upper = effectiveTarget * 60000;
      var lower = (effectiveTarget - 1) * 60000;
      if (diffMs > upper || diffMs <= lower) continue;
      var key = reminderKey(channel, ev, target);
      if (wasReminderSent(key)) continue;
      try {
        await sendFn(ev, target);
        markReminderSent(key);
      } catch (err) {
        logFn('Lembrete agenda: ' + err.message);
      }
    }
  }
}

async function checkAgendamentoReminders() {
  var events = await loadReminderCandidates();
  var alertas = settingsStore.getAgendamentoAlertas();

  var gmailS = getGmailSettings();
  if (isGmailReady() && gmailS.notifyAgendamentos !== false) {
    await runChannelReminders(
      events,
      'email',
      alertas.emailMinutos,
      sendAgendamentoReminderEmail,
      googleGmail.warn
    );
  }

  var waS = getWhatsappSettings();
  if (isWhatsappReady() && waS.notifyAgendamentos !== false) {
    var waDelay = settingsStore.getWhatsappDeliveryDelay();
    await runChannelReminders(
      events,
      'whatsapp',
      alertas.whatsappMinutos,
      sendAgendamentoReminderWhatsapp,
      whatsapp.warn,
      waDelay
    );
  }
}

async function notifyBackupSuccess(result) {
  var filename = result.filename || 'backup';
  var drive = result.drive || {};
  var uploads = result.uploads || {};

  var gmailS = getGmailSettings();
  if (isGmailReady() && gmailS.notifyBackup !== false) {
    var mail = emailTemplates.buildBackupSuccess(result);

    try {
      await googleGmail.sendEmail({ subject: mail.subject, html: mail.html });
    } catch (err) {
      googleGmail.warn('Backup OK: ' + err.message);
    }
  }

  var waS = getWhatsappSettings();
  if (isWhatsappReady() && waS.notifyBackup !== false) {
    try {
      await whatsapp.sendMessage(whatsappTemplates.buildBackupSuccess(result));
    } catch (err) {
      whatsapp.warn('Backup OK: ' + err.message);
    }
  }
}

async function notifyBackupFailure(message) {
  var text = String(message || 'Erro desconhecido');
  var gmailS = getGmailSettings();

  if (isGmailReady() && gmailS.notifyBackup !== false) {
    var mail = emailTemplates.buildBackupFailure(text);

    try {
      await googleGmail.sendEmail({
        subject: mail.subject,
        html: mail.html
      });
    } catch (err) {
      googleGmail.warn('Backup falha: ' + err.message);
    }
  }

  var waS = getWhatsappSettings();
  if (isWhatsappReady() && waS.notifyBackup !== false) {
    try {
      await whatsapp.sendMessage(whatsappTemplates.buildBackupFailure(text));
    } catch (err) {
      whatsapp.warn('Backup falha: ' + err.message);
    }
  }
}

async function buildWeeklyDigestData() {
  var now = new Date();
  var weekAgo = new Date(now);
  weekAgo.setDate(weekAgo.getDate() - 7);

  var totalTarefas = await Tarefa.countDocuments({ data: { $gte: weekAgo, $lte: now } });
  var concluidas = await Tarefa.countDocuments({
    concluidaEm: { $gte: weekAgo, $lte: now }
  });
  var pendentes = await Tarefa.countDocuments({ concluida: false });
  var proximos = await loadUpcomingEvents(8);

  return {
    totalTarefas: totalTarefas,
    concluidas: concluidas,
    pendentes: pendentes,
    proximos: proximos
  };
}

async function sendWeeklyDigestEmail() {
  var s = getGmailSettings();
  if (!isGmailReady() || s.weeklyDigest === false) return;

  var data = await buildWeeklyDigestData();
  var mail = emailTemplates.buildWeeklyDigest(data, formatDateTime);

  await googleGmail.sendEmail({
    subject: mail.subject,
    html: mail.html
  });

  var state = readState();
  state.lastDigestWeek = getISOWeek(new Date());
  writeState(state);
  settingsStore.setLastWeeklyDigest();
}

async function sendWeeklyDigestWhatsapp() {
  var s = getWhatsappSettings();
  if (!isWhatsappReady() || s.weeklyDigest === false) return;

  var data = await buildWeeklyDigestData();
  await whatsapp.sendMessage(whatsappTemplates.buildWeeklyDigest(data, formatDateTime));

  var state = readState();
  state.lastWhatsappDigestWeek = getISOWeek(new Date());
  writeState(state);
  settingsStore.setLastWhatsappDigest();
}

async function sendWeeklyDigest() {
  await sendWeeklyDigestEmail();
  await sendWeeklyDigestWhatsapp();
}

async function checkWeeklyDigest() {
  var now = new Date();
  var weekKey = getISOWeek(now);
  var state = readState();

  var gmailS = getGmailSettings();
  if (isGmailReady() && gmailS.weeklyDigest !== false) {
    var digestDay = typeof gmailS.digestDay === 'number' ? gmailS.digestDay : 0;
    var digestHour = typeof gmailS.digestHour === 'number' ? gmailS.digestHour : 8;
    if (now.getDay() === digestDay && now.getHours() === digestHour && now.getMinutes() === 0 &&
        state.lastDigestWeek !== weekKey) {
      try {
        await sendWeeklyDigestEmail();
      } catch (err) {
        googleGmail.warn('Resumo semanal: ' + err.message);
      }
    }
  }

  var waS = getWhatsappSettings();
  if (isWhatsappReady() && waS.weeklyDigest !== false) {
    var waDay = typeof waS.digestDay === 'number' ? waS.digestDay : 0;
    var waHour = typeof waS.digestHour === 'number' ? waS.digestHour : 8;
    if (now.getDay() === waDay && now.getHours() === waHour && now.getMinutes() === 0 &&
        state.lastWhatsappDigestWeek !== weekKey) {
      try {
        await sendWeeklyDigestWhatsapp();
      } catch (err) {
        whatsapp.warn('Resumo semanal: ' + err.message);
      }
    }
  }
}

var lastTickKey = null;

async function sendContasResumoMensalWhatsapp(opts) {
  opts = opts || {};
  if (!isWhatsappReady()) {
    throw new Error('WhatsApp não configurado. Vá em Configurações → Conectar e configure número + API key do CallMeBot.');
  }

  var contas = await Conta.find().sort({ nome: 1 });
  var data = contasFinanceiro.buildResumoMensal(contas);
  var waS = getWhatsappSettings();
  var hasTextMeBot = !!String(waS.textmebotApiKey || '').trim();
  var contasResumoImage = require('./contasResumoImage');
  var imageUpload = require('./imageUpload');
  var title = contasResumoImage.getResumoTitle(data);
  var imageUrl = null;
  var lastErr = null;

  try {
    var generated = await contasResumoImage.generate(data, {
      pngBase64: opts.pngBase64 || null
    });
    imageUrl = await imageUpload.uploadImagePublic(generated.pngPath);
  } catch (err) {
    lastErr = err;
    whatsapp.warn('Resumo imagem/upload: ' + err.message);
  }

  if (imageUrl) {
    try {
      await whatsapp.sendImageMessage(title, imageUrl);
      contasFinanceiro.setLastResumoMensal();
      return { modo: hasTextMeBot ? 'imagem-anexo' : 'imagem-link' };
    } catch (err) {
      lastErr = err;
      whatsapp.warn('Resumo envio imagem: ' + err.message);
      try {
        await whatsapp.sendMessage(title + '\n\n📎 ' + imageUrl);
        contasFinanceiro.setLastResumoMensal();
        return { modo: 'imagem-link' };
      } catch (err2) {
        lastErr = err2;
      }
    }
  }

  throw new Error(
    lastErr
      ? ('Não foi possível enviar a imagem do resumo: ' + lastErr.message)
      : 'Não foi possível gerar ou enviar a imagem do resumo'
  );
}

async function checkContasResumoMensal() {
  if (!contasFinanceiro.shouldSendResumoMensal()) return;
  if (!isWhatsappReady()) return;
  try {
    await sendContasResumoMensalWhatsapp();
    console.log('[WhatsApp] Resumo mensal de contas enviado');
  } catch (err) {
    whatsapp.warn('Resumo mensal de contas: ' + err.message);
  }
}

async function runScheduledChecks() {
  var tickKey = new Date().toISOString().slice(0, 16);
  if (tickKey === lastTickKey) return;
  lastTickKey = tickKey;

  try {
    await checkAgendamentoReminders();
    await checkWeeklyDigest();
    await checkContasResumoMensal();
  } catch (err) {
    console.warn('[Notificações]', err.message);
  }
}

async function sendTestEmail() {
  var mail = emailTemplates.buildTestEmail();
  await googleGmail.sendEmail({
    subject: mail.subject,
    html: mail.html
  });
}

async function sendTestWhatsapp() {
  await whatsapp.sendMessage(whatsappTemplates.buildTestMessage(), { force: true });
}

module.exports = {
  runScheduledChecks: runScheduledChecks,
  notifyBackupSuccess: notifyBackupSuccess,
  notifyBackupFailure: notifyBackupFailure,
  sendTestEmail: sendTestEmail,
  sendTestWhatsapp: sendTestWhatsapp,
  sendWeeklyDigest: sendWeeklyDigest,
  sendWeeklyDigestEmail: sendWeeklyDigestEmail,
  sendWeeklyDigestWhatsapp: sendWeeklyDigestWhatsapp,
  checkAgendamentoReminders: checkAgendamentoReminders,
  sendContasResumoMensalWhatsapp: sendContasResumoMensalWhatsapp
};
