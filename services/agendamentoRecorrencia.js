function pad(n) {
  return n < 10 ? '0' + n : '' + n;
}

function dateKeyFromDate(dt) {
  return dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate());
}

function parseHora(hora) {
  if (!hora) return null;
  var parts = String(hora).split(':');
  if (parts.length < 2) return null;
  var h = parseInt(parts[0], 10);
  var m = parseInt(parts[1], 10);
  if (isNaN(h) || isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
  return { h: h, m: m };
}

function startOfDay(dt) {
  return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate(), 0, 0, 0, 0);
}

function endOfDay(dt) {
  return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate(), 23, 59, 59, 999);
}

function expandRecorrencias(rules, inicio, fim) {
  var results = [];
  var rangeStart = startOfDay(inicio);
  var rangeEnd = endOfDay(fim);

  rules.forEach(function(rule) {
    if (!rule.ativo) return;

    var hora = parseHora(rule.hora);
    if (!hora) return;

    var dias = rule.diasSemana || [];
    if (!dias.length) return;

    var ruleStart = rule.dataInicio ? startOfDay(new Date(rule.dataInicio)) : rangeStart;
    var ruleEnd = rule.dataFim ? endOfDay(new Date(rule.dataFim)) : rangeEnd;

    var cursor = new Date(rangeStart);
    while (cursor <= rangeEnd) {
      if (cursor >= ruleStart && cursor <= ruleEnd) {
        var dow = cursor.getDay();
        if (dias.indexOf(dow) >= 0) {
          var dataHora = new Date(
            cursor.getFullYear(),
            cursor.getMonth(),
            cursor.getDate(),
            hora.h,
            hora.m,
            0,
            0
          );
          var key = dateKeyFromDate(cursor);
          var ruleId = String(rule._id);

          results.push({
            _id: 'rec:' + ruleId + ':' + key,
            recorrenciaId: ruleId,
            recorrente: true,
            titulo: rule.titulo,
            descricao: rule.descricao || '',
            dataHora: dataHora,
            hora: rule.hora,
            diasSemana: dias.slice(),
            dataInicio: rule.dataInicio,
            dataFim: rule.dataFim,
            ativo: rule.ativo,
            tipo: rule.tipo || 'outro'
          });
        }
      }
      cursor.setDate(cursor.getDate() + 1);
    }
  });

  results.sort(function(a, b) {
    return new Date(a.dataHora) - new Date(b.dataHora);
  });

  return results;
}

function mergeAgendamentos(unicos, recorrentes) {
  return unicos.concat(recorrentes).sort(function(a, b) {
    return new Date(a.dataHora) - new Date(b.dataHora);
  });
}

function formatDiasSemana(dias) {
  var labels = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  return (dias || []).slice().sort(function(a, b) { return a - b; }).map(function(d) {
    return labels[d] || d;
  }).join(', ');
}

module.exports = {
  expandRecorrencias: expandRecorrencias,
  mergeAgendamentos: mergeAgendamentos,
  formatDiasSemana: formatDiasSemana,
  parseHora: parseHora
};
