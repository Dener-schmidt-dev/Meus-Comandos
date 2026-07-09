var TIPOS = {
  reuniao: { label: 'Reunião', cor: '#2563EB' },
  backup: { label: 'Backup', cor: '#22C55E' },
  desenvolvimento: { label: 'Desenvolvimento', cor: '#A855F7' },
  planejamento: { label: 'Planejamento', cor: '#F97316' },
  rotina: { label: 'Rotina', cor: '#EAB308' },
  outro: { label: 'Outro', cor: '#94A3B8' }
};

var LEGACY_MAP = {
  daily: 'desenvolvimento',
  publicacao: 'rotina',
  reuniao: 'reuniao',
  outro: 'outro'
};

function normalizeTipo(tipo) {
  if (TIPOS[tipo]) return tipo;
  if (LEGACY_MAP[tipo]) return LEGACY_MAP[tipo];
  return 'outro';
}

function corForTipo(tipo) {
  return TIPOS[normalizeTipo(tipo)].cor;
}

function labelForTipo(tipo) {
  return TIPOS[normalizeTipo(tipo)].label;
}

module.exports = {
  TIPOS: TIPOS,
  LEGACY_MAP: LEGACY_MAP,
  normalizeTipo: normalizeTipo,
  corForTipo: corForTipo,
  labelForTipo: labelForTipo
};
