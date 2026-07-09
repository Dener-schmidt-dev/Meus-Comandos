const APP_URL = 'http://localhost:3000';
const BRAND = 'Meus Comandos';
const BRAND_COLOR = '#2563eb';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatMinutesLabel(minutes) {
  if (minutes >= 60 && minutes % 60 === 0) {
    var h = minutes / 60;
    return h === 1 ? '1 hora' : h + ' horas';
  }
  return minutes + ' minutos';
}

function urgencyTheme(minutes) {
  if (minutes <= 5) {
    return { accent: '#dc2626', light: '#fef2f2', badge: 'URGENTE', emoji: '🔴', pulse: true };
  }
  if (minutes <= 15) {
    return { accent: '#ea580c', light: '#fff7ed', badge: 'ATENÇÃO', emoji: '⚠️', pulse: true };
  }
  if (minutes <= 60) {
    return { accent: '#2563eb', light: '#eff6ff', badge: 'LEMBRETE', emoji: '📅', pulse: false };
  }
  return { accent: '#4f46e5', light: '#eef2ff', badge: 'AGENDA', emoji: '🗓️', pulse: false };
}

function buildButton(url, label) {
  return '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:20px 0 8px">' +
    '<tr><td style="border-radius:8px;background:' + BRAND_COLOR + '">' +
    '<a href="' + escapeHtml(url) + '" style="display:inline-block;padding:12px 24px;color:#ffffff;' +
    'font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:bold;text-decoration:none">' +
    escapeHtml(label) + '</a></td></tr></table>';
}

function buildInfoCard(rows) {
  var inner = rows.map(function(row) {
    return '<tr>' +
      '<td style="padding:10px 14px;border-bottom:1px solid #e5e7eb;width:36px;font-size:18px;vertical-align:top">' +
        row.icon + '</td>' +
      '<td style="padding:10px 14px;border-bottom:1px solid #e5e7eb;vertical-align:top">' +
        '<div style="font-size:11px;color:#6b7280;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:2px">' +
          escapeHtml(row.label) + '</div>' +
        '<div style="font-size:15px;color:#111827;font-weight:600">' + row.value + '</div>' +
      '</td></tr>';
  }).join('');

  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" ' +
    'style="border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;background:#fafafa;margin:16px 0">' +
    inner + '</table>';
}

function buildEmailLayout(opts) {
  opts = opts || {};
  var accent = opts.accent || BRAND_COLOR;
  var headerBg = opts.headerBg || 'linear-gradient(135deg,#1e3a8a 0%,#2563eb 100%)';
  var badgeHtml = '';
  if (opts.badge) {
    var pulseStyle = opts.pulse
      ? 'animation:pulse-badge 1.4s ease-in-out infinite;'
      : '';
    badgeHtml = '<div style="display:inline-block;margin-top:12px;padding:6px 14px;border-radius:20px;' +
      'background:rgba(255,255,255,0.2);color:#fff;font-size:12px;font-weight:bold;letter-spacing:1px;' +
      pulseStyle + '">' + escapeHtml(opts.badgeEmoji || '') + ' ' + escapeHtml(opts.badge) + '</div>';
  }

  return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<style>@keyframes pulse-badge{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.85;transform:scale(1.02)}}' +
    '</style></head>' +
    '<body style="margin:0;padding:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:24px 12px">' +
    '<tr><td align="center">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;' +
    'border-radius:12px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08)">' +

    '<tr><td style="background:' + headerBg + ';padding:28px 24px;text-align:center">' +
    '<div style="font-size:13px;color:rgba(255,255,255,0.85);letter-spacing:1px;text-transform:uppercase">' +
      escapeHtml(BRAND) + '</div>' +
    '<div style="font-size:22px;color:#ffffff;font-weight:bold;margin-top:8px;line-height:1.3">' +
      opts.headerTitle + '</div>' +
    (opts.headerSubtitle
      ? '<div style="font-size:14px;color:rgba(255,255,255,0.9);margin-top:6px">' + opts.headerSubtitle + '</div>'
      : '') +
    badgeHtml +
    '</td></tr>' +

    '<tr><td style="padding:24px 24px 8px;color:#374151;font-size:15px;line-height:1.6">' +
    opts.bodyHtml +
    '</td></tr>' +

    '<tr><td style="padding:8px 24px 24px;border-top:1px solid #f3f4f6">' +
    '<p style="margin:0;font-size:11px;color:#9ca3af;text-align:center;line-height:1.5">' +
    'Enviado automaticamente por <a href="' + APP_URL + '" style="color:' + accent + ';text-decoration:none;font-weight:600">' +
    escapeHtml(BRAND) + '</a><br>localhost · uso pessoal</p></td></tr>' +

    '</table></td></tr></table></body></html>';
}

function buildAgendamentoReminder(evento, minutes, formatDateTime) {
  var theme = urgencyTheme(minutes);
  var label = formatMinutesLabel(minutes);
  var hora = formatDateTime(evento.dataHora);
  var titulo = escapeHtml(evento.titulo);
  var descBlock = '';

  if (evento.descricao) {
    descBlock = '<div style="margin-top:16px;padding:14px 16px;background:' + theme.light + ';' +
      'border-left:4px solid ' + theme.accent + ';border-radius:0 8px 8px 0">' +
      '<div style="font-size:11px;color:#6b7280;text-transform:uppercase;margin-bottom:6px">📝 Descrição</div>' +
      '<div style="font-size:14px;color:#374151;line-height:1.5">' +
      escapeHtml(evento.descricao).replace(/\n/g, '<br>') + '</div></div>';
  }

  var body = buildInfoCard([
    { icon: '📌', label: 'Evento', value: titulo },
    { icon: '🕐', label: 'Horário', value: escapeHtml(hora) },
    { icon: '⏳', label: 'Tempo restante', value: escapeHtml('Faltam ' + label) }
  ]) + descBlock + buildButton(APP_URL + '?page=agendamentos', '📅 Abrir agenda');

  var html = buildEmailLayout({
    accent: theme.accent,
    headerBg: 'linear-gradient(135deg,' + theme.accent + ' 0%,' + BRAND_COLOR + ' 100%)',
    headerTitle: theme.emoji + ' Agendamento em ' + label,
    headerSubtitle: evento.titulo,
    badge: theme.badge,
    badgeEmoji: theme.emoji,
    pulse: theme.pulse,
    bodyHtml: body
  });

  return {
    subject: theme.emoji + ' Lembrete: ' + evento.titulo + ' — em ' + label,
    html: html
  };
}

function buildBackupSuccess(result) {
  var filename = result.filename || 'backup';
  var drive = result.drive || {};
  var uploads = result.uploads || {};
  var rows = [{ icon: '💾', label: 'Arquivo', value: '<strong>' + escapeHtml(filename) + '</strong>' }];
  var subject = '✅ Backup salvo com sucesso';

  if (uploads.zipFilename && !uploads.skipped) {
    rows.push({ icon: '📦', label: 'Uploads ZIP', value: escapeHtml(uploads.zipFilename) });
  } else if (uploads.skipped && uploads.reason === 'empty') {
    rows.push({ icon: '📂', label: 'Uploads', value: 'Pasta vazia (ZIP não criado)' });
  } else if (uploads.skipped && uploads.reason === 'disabled') {
    rows.push({ icon: '📂', label: 'Uploads', value: 'Não incluído neste backup' });
  } else if (uploads.error) {
    rows.push({ icon: '⚠️', label: 'Uploads', value: '<span style="color:#b45309">' + escapeHtml(uploads.error) + '</span>' });
  }

  if (drive.skipped) {
    rows.push({ icon: '☁️', label: 'Google Drive', value: 'Não enviado' });
  } else if (drive.error) {
    subject = '⚠️ Backup local OK — falha no Drive';
    rows.push({ icon: '☁️', label: 'Google Drive', value: '<span style="color:#b45309">' + escapeHtml(drive.error) + '</span>' });
  } else if (drive.webViewLink) {
    rows.push({ icon: '☁️', label: 'Google Drive', value: '<a href="' + escapeHtml(drive.webViewLink) + '" style="color:#2563eb">Abrir no Drive</a>' });
  } else {
    rows.push({ icon: '☁️', label: 'Google Drive', value: 'Enviado com sucesso' });
  }

  var html = buildEmailLayout({
    accent: '#16a34a',
    headerBg: 'linear-gradient(135deg,#15803d 0%,#22c55e 100%)',
    headerTitle: '✅ Backup concluído',
    headerSubtitle: filename,
    bodyHtml: buildInfoCard(rows) + buildButton(APP_URL + '?page=configuracoes&tab=backup', '⚙️ Ver backups')
  });

  return { subject: subject + ' — ' + filename, html: html };
}

function buildBackupFailure(message) {
  var text = escapeHtml(message || 'Erro desconhecido');
  var html = buildEmailLayout({
    accent: '#dc2626',
    headerBg: 'linear-gradient(135deg,#991b1b 0%,#dc2626 100%)',
    headerTitle: '❌ Falha no backup',
    headerSubtitle: 'Ação necessária',
    badge: 'ERRO',
    badgeEmoji: '🚨',
    pulse: false,
    bodyHtml: '<div style="padding:16px;background:#fef2f2;border-radius:8px;border:1px solid #fecaca;' +
      'color:#991b1b;font-size:15px;line-height:1.5">' + text + '</div>' +
      buildButton(APP_URL + '?page=configuracoes&tab=backup', '🔧 Abrir configurações')
  });

  return { subject: '❌ Meus Comandos — Falha no backup', html: html };
}

function buildWeeklyDigest(data, formatDateTime) {
  var statsHtml = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 20px">' +
    '<tr>' +
    statBox('📋', 'Total', data.totalTarefas, '#eff6ff', '#2563eb') +
    statBox('✅', 'Concluídas', data.concluidas, '#f0fdf4', '#16a34a') +
    statBox('⏳', 'Pendentes', data.pendentes, '#fff7ed', '#ea580c') +
    '</tr></table>';

  var agendaHtml = '';
  if (data.proximos.length) {
    agendaHtml = data.proximos.map(function(ev) {
      return '<tr><td style="padding:10px 0;border-bottom:1px solid #f3f4f6">' +
        '<span style="font-size:16px">📅</span> ' +
        '<strong style="color:#111827">' + escapeHtml(ev.titulo) + '</strong>' +
        '<span style="color:#6b7280;font-size:13px"> — ' + escapeHtml(formatDateTime(ev.dataHora)) + '</span>' +
        '</td></tr>';
    }).join('');
    agendaHtml = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + agendaHtml + '</table>';
  } else {
    agendaHtml = '<p style="color:#6b7280;font-size:14px;margin:0">Nenhum agendamento nos próximos 7 dias.</p>';
  }

  var body = statsHtml +
    '<div style="font-size:13px;font-weight:bold;color:#374151;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:10px">' +
    '🗓️ Próximos agendamentos</div>' + agendaHtml +
    buildButton(APP_URL, '🚀 Abrir Meus Comandos');

  var html = buildEmailLayout({
    accent: '#4f46e5',
    headerBg: 'linear-gradient(135deg,#4338ca 0%,#6366f1 100%)',
    headerTitle: '📊 Resumo semanal',
    headerSubtitle: 'Suas tarefas e agenda',
    bodyHtml: body
  });

  return { subject: '📊 Meus Comandos — Resumo semanal', html: html };
}

function statBox(emoji, label, value, bg, color) {
  return '<td width="33%" style="padding:4px">' +
    '<div style="background:' + bg + ';border-radius:10px;padding:14px 10px;text-align:center">' +
    '<div style="font-size:20px">' + emoji + '</div>' +
    '<div style="font-size:22px;font-weight:bold;color:' + color + ';margin:4px 0">' + value + '</div>' +
    '<div style="font-size:10px;color:#6b7280;text-transform:uppercase">' + label + '</div>' +
    '</div></td>';
}

function buildTestEmail() {
  var html = buildEmailLayout({
    accent: BRAND_COLOR,
    headerTitle: '✉️ Teste de notificação',
    headerSubtitle: 'Tudo funcionando!',
    bodyHtml: '<p style="margin:0 0 16px">Se você está lendo este e-mail, as <strong>notificações por Gmail</strong> ' +
      'estão configuradas corretamente no Meus Comandos.</p>' +
      buildInfoCard([
        { icon: '✅', label: 'Status', value: 'Gmail conectado e operacional' },
        { icon: '🔔', label: 'Tipos', value: 'Lembretes · Backup · Resumo semanal' }
      ]) +
      buildButton(APP_URL + '?page=configuracoes&tab=conectar', '⚙️ Configurações')
  });

  return { subject: '✅ Meus Comandos — Teste de e-mail', html: html };
}

module.exports = {
  buildAgendamentoReminder: buildAgendamentoReminder,
  buildBackupSuccess: buildBackupSuccess,
  buildBackupFailure: buildBackupFailure,
  buildWeeklyDigest: buildWeeklyDigest,
  buildTestEmail: buildTestEmail,
  escapeHtml: escapeHtml
};
