function pad(n) {
  return n < 10 ? '0' + n : '' + n;
}

function toIcsDate(dt) {
  return dt.getUTCFullYear() +
    pad(dt.getUTCMonth() + 1) +
    pad(dt.getUTCDate()) + 'T' +
    pad(dt.getUTCHours()) +
    pad(dt.getUTCMinutes()) +
    pad(dt.getUTCSeconds()) + 'Z';
}

function escapeIcs(text) {
  return String(text || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

function buildIcs(events) {
  var lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Meus Comandos//Agendamentos//PT',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH'
  ];

  events.forEach(function(ev, index) {
    var start = new Date(ev.dataHora);
    var end = new Date(start.getTime() + 60 * 60 * 1000);
    var uid = String(ev._id).replace(/[^a-zA-Z0-9-]/g, '') + '@meus-comandos';

    lines.push('BEGIN:VEVENT');
    lines.push('UID:' + uid);
    lines.push('DTSTAMP:' + toIcsDate(new Date()));
    lines.push('DTSTART:' + toIcsDate(start));
    lines.push('DTEND:' + toIcsDate(end));
    lines.push('SUMMARY:' + escapeIcs(ev.titulo));
    if (ev.descricao) {
      lines.push('DESCRIPTION:' + escapeIcs(ev.descricao));
    }
    if (ev.recorrente) {
      lines.push('CATEGORIES:Rotina');
    }
    lines.push('END:VEVENT');
  });

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

module.exports = {
  buildIcs: buildIcs
};
