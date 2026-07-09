const APP_URL = 'http://localhost:3000';
const BRAND = 'Meus Comandos';
const SEP = '━━━━━━━━━━━━━━━━━━';

function formatMinutesLabel(minutes) {
  if (minutes >= 60 && minutes % 60 === 0) {
    var h = minutes / 60;
    return h === 1 ? '1 hora' : h + ' horas';
  }
  return minutes + ' minutos';
}

function urgencyTheme(minutes) {
  if (minutes <= 5) {
    return { badge: 'URGENTE', emoji: '🔴', alert: '⏰' };
  }
  if (minutes <= 15) {
    return { badge: 'ATENÇÃO', emoji: '⚠️', alert: '⏰' };
  }
  if (minutes <= 60) {
    return { badge: 'LEMBRETE', emoji: '📅', alert: '📌' };
  }
  return { badge: 'AGENDA', emoji: '🗓️', alert: '📋' };
}

function headerLine(emoji) {
  return SEP + '\n' + emoji + ' *' + BRAND.toUpperCase() + '*\n' + SEP;
}

function footerLine() {
  return SEP + '\n_Enviado automaticamente_';
}

function buildAgendamentoReminder(evento, minutes, formatDateTime) {
  var theme = urgencyTheme(minutes);
  var label = formatMinutesLabel(minutes);
  var hora = formatDateTime(evento.dataHora);
  var lines = [
    headerLine(theme.emoji),
    '',
    theme.alert + ' *' + theme.badge + ' — faltam ' + label + '*',
    '',
    '📌 *' + evento.titulo + '*',
    '🕐 Horário: _' + hora + '_',
    '⏳ Tempo restante: *' + label + '*'
  ];

  if (evento.descricao) {
    lines.push('', '📝 *Descrição*', String(evento.descricao).slice(0, 400));
  }

  lines.push('', '🔗 ' + APP_URL + '?page=agendamentos', '', footerLine());
  return lines.join('\n');
}

function buildBackupSuccess(result) {
  var filename = result.filename || 'backup';
  var drive = result.drive || {};
  var uploads = result.uploads || {};
  var lines = [
    headerLine('✅'),
    '',
    '💾 *Backup concluído*',
    '',
    '📁 Arquivo: *' + filename + '*'
  ];

  if (uploads.zipFilename && !uploads.skipped) {
    lines.push('📦 Uploads: ' + uploads.zipFilename);
  } else if (uploads.skipped && uploads.reason === 'empty') {
    lines.push('📂 Uploads: pasta vazia');
  } else if (uploads.skipped && uploads.reason === 'disabled') {
    lines.push('📂 Uploads: não incluído');
  } else if (uploads.error) {
    lines.push('⚠️ Uploads: ' + uploads.error);
  }

  if (drive.skipped) {
    lines.push('☁️ Drive: não enviado');
  } else if (drive.error) {
    lines.push('☁️ Drive: _falha — ' + drive.error + '_');
  } else if (drive.webViewLink) {
    lines.push('☁️ Drive: ' + drive.webViewLink);
  } else {
    lines.push('☁️ Drive: enviado com sucesso');
  }

  lines.push('', '🔗 ' + APP_URL + '?page=configuracoes&tab=backup', '', footerLine());
  return lines.join('\n');
}

function buildBackupFailure(message) {
  var text = String(message || 'Erro desconhecido');
  return [
    headerLine('🚨'),
    '',
    '❌ *Falha no backup*',
    '',
    text,
    '',
    '🔗 ' + APP_URL + '?page=configuracoes&tab=backup',
    '',
    footerLine()
  ].join('\n');
}

function buildWeeklyDigest(data, formatDateTime) {
  var lines = [
    headerLine('📊'),
    '',
    '*Resumo semanal*',
    '',
    '📋 Tarefas (7 dias)',
    '   • Total: *' + data.totalTarefas + '*',
    '   • Concluídas: *' + data.concluidas + '*',
    '   • Pendentes: *' + data.pendentes + '*',
    '',
    '🗓️ *Próximos agendamentos*'
  ];

  if (data.proximos.length) {
    data.proximos.forEach(function(ev) {
      lines.push('   • *' + ev.titulo + '* — _' + formatDateTime(ev.dataHora) + '_');
    });
  } else {
    lines.push('   _Nenhum nos próximos 7 dias_');
  }

  lines.push('', '🔗 ' + APP_URL, '', footerLine());
  return lines.join('\n');
}

function buildTestMessage() {
  return [
    headerLine('✅'),
    '',
    '✉️ *Teste de notificação*',
    '',
    'Se você recebeu esta mensagem, o *WhatsApp* está configurado corretamente no Meus Comandos.',
    '',
    '🔔 Tipos ativos:',
    '   • Lembretes de agenda',
    '   • Backup',
    '   • Resumo semanal',
    '',
    '🔗 ' + APP_URL + '?page=configuracoes&tab=conectar',
    '',
    footerLine()
  ].join('\n');
}

function buildContasResumoMensal(data) {
  var MESES = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];
  var mesNome = MESES[(data.mes || 1) - 1] || '';
  var lines = [
    headerLine('💳'),
    '',
    '*Resumo de contas — ' + mesNome + '/' + data.ano + '*',
    ''
  ];

  if (data.itens && data.itens.length) {
    lines.push('*Parcelas do mês:*');
    data.itens.forEach(function(item) {
      var icon = item.pago ? '✅' : '⏳';
      var tipo = item.recorrente ? ' (recorrente)' : '';
      lines.push(icon + ' *' + item.nome + '*' + tipo + ' — R$ ' + formatMoneyBr(item.valor) + (item.pago ? ' (pago)' : ''));
    });
  } else if (data.linhas && data.linhas.length) {
    lines.push('*Parcelas do mês:*');
    data.linhas.forEach(function(l) { lines.push(l); });
  } else {
    lines.push('_Nenhuma conta ativa neste mês_');
  }

  lines.push(
    '',
    '💰 *Totais*',
    '   • A pagar: *R$ ' + formatMoneyBr(data.totalPendente) + '*',
    '   • Já pagas: *R$ ' + formatMoneyBr(data.totalPago) + '*',
    '   • Imposto + contab.: *R$ ' + formatMoneyBr(data.despesasFixas) + '*',
    '   • Receita: *R$ ' + formatMoneyBr(data.receita) + '*',
    '   • Sobra estimada: *R$ ' + formatMoneyBr(data.sobraEstimada) + '*',
    '',
    '🔗 ' + APP_URL + '?page=contas',
    '',
    footerLine()
  );

  return lines.join('\n');
}

function formatMoneyBr(n) {
  return (Number(n) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

module.exports = {
  buildAgendamentoReminder: buildAgendamentoReminder,
  buildBackupSuccess: buildBackupSuccess,
  buildBackupFailure: buildBackupFailure,
  buildWeeklyDigest: buildWeeklyDigest,
  buildTestMessage: buildTestMessage,
  buildContasResumoMensal: buildContasResumoMensal
};
