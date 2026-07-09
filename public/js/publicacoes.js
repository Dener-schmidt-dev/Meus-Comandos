(function() {
  'use strict';

  var cache = [];
  var tiposApi = ['Sistema', 'Painel', 'Central de Ajuda', 'Assinador', 'Outros'];
  var expandedId = null;
  var editingId = null;
  var chartPeriod = 7;
  var currentPage = 1;
  var PAGE_SIZE = 5;

  var CHART_COLORS = [
    '#4f8cff', '#22c55e', '#f59e0b', '#a855f7', '#ec4899',
    '#14b8a6', '#f97316', '#ef4444', '#6366f1', '#84cc16'
  ];

  var charts = {
    timeline: null,
    apis: null,
    publishers: null,
    versions: null
  };

  var PERIOD_LABELS = {
    7: 'Últimos 7 dias',
    15: 'Últimos 15 dias',
    30: 'Últimos 30 dias'
  };

  function u() { return window.MCUtils; }
  function $(id) { return document.getElementById(id); }

  var TIPO_CLASS = {
    'Sistema': 'tag-sistema',
    'Painel': 'tag-painel',
    'Central de Ajuda': 'tag-central',
    'Assinador': 'tag-assinador',
    'Outros': 'tag-outros'
  };

  function escapeHtml(s) {
    return u().escapeHtml(s);
  }

  function escapeAttr(s) {
    return u().escapeAttr(s);
  }

  function formatDateTime(d) {
    if (!d) return '—';
    var dt = new Date(d);
    if (isNaN(dt.getTime())) return '—';
    return dt.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function toDatetimeLocalValue(d) {
    var dt = d ? new Date(d) : new Date();
    if (isNaN(dt.getTime())) dt = new Date();
    var pad = function(n) { return String(n).padStart(2, '0'); };
    return dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate()) +
      'T' + pad(dt.getHours()) + ':' + pad(dt.getMinutes());
  }

  function hexToRgba(hex, alpha) {
    var h = hex.replace('#', '');
    if (h.length === 3) {
      h = h.split('').map(function(c) { return c + c; }).join('');
    }
    var r = parseInt(h.slice(0, 2), 16);
    var g = parseInt(h.slice(2, 4), 16);
    var b = parseInt(h.slice(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  function chartColor(index) {
    return CHART_COLORS[index % CHART_COLORS.length];
  }

  function truncateLabel(text, max) {
    max = max || 16;
    if (!text || text.length <= max) return text;
    return text.slice(0, max - 1) + '…';
  }

  var COMPACT_TICKS = { font: { size: 9 }, maxRotation: 0, autoSkip: true };

  function verticalGradient(chart, color, topAlpha, bottomAlpha) {
    var ctx = chart.ctx;
    var area = chart.chartArea;
    if (!area) return hexToRgba(color, topAlpha);
    var g = ctx.createLinearGradient(0, area.top, 0, area.bottom);
    g.addColorStop(0, hexToRgba(color, topAlpha));
    g.addColorStop(1, hexToRgba(color, bottomAlpha));
    return g;
  }

  function tooltipStyle() {
    return {
      backgroundColor: 'rgba(15, 17, 23, 0.92)',
      borderColor: 'rgba(79, 140, 255, 0.35)',
      borderWidth: 1,
      titleColor: '#e4e6ed',
      bodyColor: '#a0a5b5',
      padding: 10,
      cornerRadius: 8,
      displayColors: true,
      boxPadding: 4,
      caretSize: 6
    };
  }

  function hoverCursor(chart, evt, elements) {
    var target = evt.native ? evt.native.target : evt.target;
    if (target) target.style.cursor = elements.length ? 'pointer' : 'default';
  }

  function startOfDay(d) {
    var dt = new Date(d);
    dt.setHours(0, 0, 0, 0);
    return dt;
  }

  function filterByPeriod(list, days) {
    var cutoff = startOfDay(new Date());
    cutoff.setDate(cutoff.getDate() - (days - 1));
    return list.filter(function(pub) {
      var dt = new Date(pub.dataPublicacao);
      return !isNaN(dt.getTime()) && dt >= cutoff;
    });
  }

  function countMap(items, keyFn) {
    var map = {};
    items.forEach(function(item) {
      var key = keyFn(item);
      if (!key) return;
      map[key] = (map[key] || 0) + 1;
    });
    return Object.keys(map).map(function(key) {
      return { label: key, total: map[key] };
    }).sort(function(a, b) { return b.total - a.total; });
  }

  function buildTimelineData(filtered, days) {
    var labels = [];
    var values = [];
    var today = startOfDay(new Date());

    for (var i = days - 1; i >= 0; i--) {
      var day = new Date(today);
      day.setDate(day.getDate() - i);
      labels.push(day.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }));
      var count = filtered.filter(function(pub) {
        return startOfDay(pub.dataPublicacao).getTime() === day.getTime();
      }).length;
      values.push(count);
    }

    return { labels: labels, values: values };
  }

  function destroyCharts() {
    Object.keys(charts).forEach(function(key) {
      if (charts[key]) {
        charts[key].destroy();
        charts[key] = null;
      }
    });
  }

  function setKpi(id, value) {
    var el = $(id);
    if (el) el.textContent = value;
  }

  function renderAnalytics() {
    var section = $('pub-analytics');
    if (!section) return;

    if (!cache.length) {
      section.classList.add('hidden');
      destroyCharts();
      return;
    }

    section.classList.remove('hidden');

    var filtered = filterByPeriod(cache, chartPeriod);
    var periodLabel = $('pub-analytics-period-label');
    if (periodLabel) {
      periodLabel.textContent = PERIOD_LABELS[chartPeriod] || ('Últimos ' + chartPeriod + ' dias');
    }

    var allApis = [];
    var allTarefas = 0;
    filtered.forEach(function(pub) {
      if (pub.apis) allApis = allApis.concat(pub.apis);
      if (pub.tarefas) allTarefas += pub.tarefas.length;
    });

    var publishers = countMap(filtered, function(pub) { return pub.publicadoPor; });

    setKpi('pub-kpi-publicacoes', filtered.length);
    setKpi('pub-kpi-apis', allApis.length);
    setKpi('pub-kpi-tarefas', allTarefas);
    setKpi('pub-kpi-publishers', publishers.length);

    var donutTotal = $('pub-donut-total');
    if (donutTotal) donutTotal.textContent = filtered.length;

    if (typeof Chart === 'undefined') return;

    destroyCharts();

    var timeline = buildTimelineData(filtered, chartPeriod);
    var apiStats = countMap(allApis, function(api) { return api.nome; }).slice(0, 5);
    var versionStats = countMap(allApis, function(api) {
      return api.nome + ' v' + api.versao;
    }).slice(0, 5);
    var publisherStats = publishers.slice(0, 5);

    var ctxTimeline = $('pub-chart-timeline');
    if (ctxTimeline) {
      charts.timeline = new Chart(ctxTimeline, {
        type: 'line',
        data: {
          labels: timeline.labels,
          datasets: [{
            label: 'Publicações',
            data: timeline.values,
            borderColor: '#4f8cff',
            backgroundColor: function(context) {
              return verticalGradient(context.chart, '#4f8cff', 0.35, 0.02);
            },
            fill: true,
            tension: 0.35,
            borderWidth: 2,
            pointRadius: timeline.values.map(function(v) { return v > 0 ? 2.5 : 0; }),
            pointHoverRadius: 4,
            pointBackgroundColor: '#4f8cff',
            pointBorderColor: '#fff',
            pointBorderWidth: 1.5
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: { duration: 600, easing: 'easeOutQuart' },
          layout: { padding: { top: 0, right: 2, bottom: 0, left: 0 } },
          plugins: {
            legend: { display: false },
            tooltip: Object.assign({}, tooltipStyle(), {
              callbacks: {
                label: function(tip) {
                  return tip.raw + (tip.raw === 1 ? ' publicação' : ' publicações');
                }
              }
            })
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: Object.assign({}, COMPACT_TICKS, { maxTicksLimit: 6 })
            },
            y: {
              beginAtZero: true,
              ticks: Object.assign({}, COMPACT_TICKS, { stepSize: 1, precision: 0, maxTicksLimit: 4 }),
              grid: { color: 'rgba(45, 51, 72, 0.25)' }
            }
          },
          onHover: hoverCursor
        }
      });
    }

    var ctxApis = $('pub-chart-apis');
    if (ctxApis) {
      var hasApis = apiStats.length > 0;
      charts.apis = new Chart(ctxApis, {
        type: 'bar',
        data: {
          labels: hasApis ? apiStats.map(function(s) { return truncateLabel(s.label, 14); }) : ['Sem dados'],
          datasets: [{
            label: 'Publicações',
            data: hasApis ? apiStats.map(function(s) { return s.total; }) : [0],
            backgroundColor: hasApis
              ? apiStats.map(function(_, i) { return hexToRgba(chartColor(i), 0.78); })
              : ['rgba(45, 51, 72, 0.25)'],
            borderColor: hasApis
              ? apiStats.map(function(_, i) { return chartColor(i); })
              : ['rgba(45, 51, 72, 0.4)'],
            borderWidth: 1,
            borderRadius: 4,
            borderSkipped: false,
            barThickness: 10
          }]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          animation: { duration: 500, easing: 'easeOutQuart' },
          layout: { padding: { top: 0, right: 2, bottom: 0, left: 0 } },
          plugins: {
            legend: { display: false },
            tooltip: Object.assign({}, tooltipStyle(), {
              callbacks: {
                title: function(items) {
                  if (!hasApis || !items.length) return '';
                  return apiStats[items[0].dataIndex].label;
                },
                label: function(tip) {
                  if (!hasApis) return 'Nenhuma API no período';
                  return tip.raw + (tip.raw === 1 ? ' publicação' : ' publicações');
                }
              }
            })
          },
          scales: {
            x: {
              beginAtZero: true,
              ticks: Object.assign({}, COMPACT_TICKS, { stepSize: 1, precision: 0, maxTicksLimit: 4 }),
              grid: { color: 'rgba(45, 51, 72, 0.25)' }
            },
            y: {
              grid: { display: false },
              ticks: Object.assign({}, COMPACT_TICKS, { font: { size: 8 } })
            }
          },
          onHover: hoverCursor
        }
      });
    }

    var ctxPublishers = $('pub-chart-publishers');
    if (ctxPublishers) {
      var hasPublishers = publisherStats.length > 0;
      charts.publishers = new Chart(ctxPublishers, {
        type: 'doughnut',
        data: {
          labels: hasPublishers ? publisherStats.map(function(s) { return s.label; }) : ['Sem dados'],
          datasets: [{
            data: hasPublishers ? publisherStats.map(function(s) { return s.total; }) : [1],
            backgroundColor: hasPublishers
              ? publisherStats.map(function(_, i) { return hexToRgba(chartColor(i), 0.85); })
              : ['rgba(45, 51, 72, 0.25)'],
            borderColor: hasPublishers
              ? publisherStats.map(function(_, i) { return chartColor(i); })
              : ['rgba(45, 51, 72, 0.4)'],
            borderWidth: 1.5,
            hoverOffset: 4,
            spacing: 1
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '68%',
          animation: { animateRotate: true, duration: 600, easing: 'easeOutQuart' },
          layout: { padding: 0 },
          plugins: {
            legend: { display: false },
            tooltip: Object.assign({}, tooltipStyle(), {
              callbacks: {
                label: function(tip) {
                  if (!hasPublishers) return 'Nenhuma publicação no período';
                  var sum = publisherStats.reduce(function(acc, s) { return acc + s.total; }, 0);
                  var pct = sum ? Math.round((tip.raw / sum) * 100) : 0;
                  return tip.label + ': ' + tip.raw + ' (' + pct + '%)';
                }
              }
            })
          },
          onHover: hoverCursor
        }
      });
    }

    var ctxVersions = $('pub-chart-versions');
    if (ctxVersions) {
      var hasVersions = versionStats.length > 0;
      charts.versions = new Chart(ctxVersions, {
        type: 'bar',
        data: {
          labels: hasVersions ? versionStats.map(function(s) { return truncateLabel(s.label, 12); }) : ['Sem dados'],
          datasets: [{
            label: 'Ocorrências',
            data: hasVersions ? versionStats.map(function(s) { return s.total; }) : [0],
            backgroundColor: function(context) {
              if (!hasVersions) return 'rgba(45, 51, 72, 0.25)';
              return verticalGradient(context.chart, chartColor(context.dataIndex), 0.85, 0.3);
            },
            borderColor: hasVersions
              ? versionStats.map(function(_, i) { return chartColor(i); })
              : ['rgba(45, 51, 72, 0.4)'],
            borderWidth: 1,
            borderRadius: { topLeft: 4, topRight: 4 },
            borderSkipped: false,
            barPercentage: 0.55,
            maxBarThickness: 18
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: { duration: 500, easing: 'easeOutQuart' },
          layout: { padding: { top: 0, right: 2, bottom: 0, left: 0 } },
          plugins: {
            legend: { display: false },
            tooltip: Object.assign({}, tooltipStyle(), {
              callbacks: {
                title: function(items) {
                  if (!hasVersions || !items.length) return '';
                  return versionStats[items[0].dataIndex].label;
                },
                label: function(tip) {
                  if (!hasVersions) return 'Nenhuma versão no período';
                  return tip.raw + (tip.raw === 1 ? ' vez' : ' vezes');
                }
              }
            })
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: Object.assign({}, COMPACT_TICKS, { maxTicksLimit: 5, font: { size: 8 } })
            },
            y: {
              beginAtZero: true,
              ticks: Object.assign({}, COMPACT_TICKS, { stepSize: 1, precision: 0, maxTicksLimit: 4 }),
              grid: { color: 'rgba(45, 51, 72, 0.25)' }
            }
          },
          onHover: hoverCursor
        }
      });
    }
  }

  function renderBrandLink(url, brand, title) {
    if (!url) return '<span class="pub-link-empty">—</span>';
    return '<a href="' + escapeAttr(url) + '" target="_blank" rel="noopener noreferrer" ' +
      'class="pub-brand-link pub-brand-link-' + brand + '" title="' + escapeAttr(title || url) + '">' +
      u().brandIcon(brand, 20) + '</a>';
  }

  function renderApiTags(apis) {
    if (!apis || !apis.length) return '<span class="pub-subtable-empty">—</span>';
    return '<div class="pub-apis-tags">' + apis.map(function(api) {
      var cls = TIPO_CLASS[api.tipo] || 'tag-outros';
      var title = 'Versão ' + api.versao + (api.tipo ? ' · ' + api.tipo : '');
      return '<span class="pub-api-tag ' + cls + '" title="' + escapeAttr(title) + '">' +
        escapeHtml(api.nome) + '</span>';
    }).join('') + '</div>';
  }

  function renderSubtable(tarefas) {
    if (!tarefas || !tarefas.length) {
      return '<div class="pub-subtable-empty">Nenhuma tarefa vinculada a esta publicação.</div>';
    }
    var rows = tarefas.map(function(t) {
      return '<tr>' +
        '<td class="pub-task-name">' + escapeHtml(t.nome) + '</td>' +
        '<td class="pub-col-link">' + renderBrandLink(t.linkTarefa, 'esaas', 'Abrir tarefa no eSaaS') + '</td>' +
        '<td class="pub-col-link">' + renderBrandLink(t.linkPR, 'github', 'Abrir Pull Request') + '</td>' +
        '</tr>';
    }).join('');
    return '<table class="pub-subtable">' +
      '<thead><tr>' +
        '<th>Tarefa</th>' +
        '<th class="pub-col-link" title="Link da tarefa no eSaaS"><span class="pub-th-brand">' + u().brandIcon('esaas', 14) + '</span></th>' +
        '<th class="pub-col-link" title="Pull Request no GitHub"><span class="pub-th-brand">' + u().brandIcon('github', 14) + '</span></th>' +
      '</tr></thead>' +
      '<tbody>' + rows + '</tbody></table>';
  }

  function getTotalPages(total) {
    return Math.max(1, Math.ceil(total / PAGE_SIZE));
  }

  function clampCurrentPage(total) {
    var totalPages = getTotalPages(total);
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;
  }

  function renderPagination(total) {
    var pagination = $('pub-pagination');
    var info = $('pub-pagination-info');
    var prev = $('pub-page-prev');
    var next = $('pub-page-next');
    var numbers = $('pub-page-numbers');

    if (!pagination) return;

    if (!total) {
      pagination.classList.add('hidden');
      if (info) info.textContent = 'Mostrando 0 de 0 publicações';
      if (prev) prev.disabled = true;
      if (next) next.disabled = true;
      if (numbers) numbers.innerHTML = '';
      return;
    }

    clampCurrentPage(total);
    pagination.classList.remove('hidden');

    var totalPages = getTotalPages(total);
    var start = (currentPage - 1) * PAGE_SIZE + 1;
    var end = Math.min(currentPage * PAGE_SIZE, total);

    if (info) {
      info.textContent = 'Mostrando ' + start + ' a ' + end + ' de ' + total + ' publicações';
    }
    if (prev) prev.disabled = currentPage <= 1;
    if (next) next.disabled = currentPage >= totalPages;

    if (!numbers) return;

    var html = '';
    for (var p = 1; p <= totalPages; p++) {
      if (totalPages > 7 && p > 3 && p < totalPages - 2 && Math.abs(p - currentPage) > 1) {
        if (p === 4 || p === totalPages - 3) html += '<span class="pub-page-ellipsis">…</span>';
        continue;
      }
      html += '<button type="button" class="pub-page-num' + (p === currentPage ? ' active' : '') + '" data-page="' + p + '">' + p + '</button>';
    }
    numbers.innerHTML = html;
  }

  function goToPage(page) {
    var totalPages = getTotalPages(cache.length);
    page = Math.max(1, Math.min(page, totalPages));
    if (page === currentPage) return;
    currentPage = page;
    expandedId = null;
    renderTable();
  }

  function renderTable() {
    var wrap = $('pub-table-wrap');
    var empty = $('pub-empty');
    if (!wrap) return;

    if (!cache.length) {
      wrap.innerHTML = '';
      if (empty) empty.classList.remove('hidden');
      renderPagination(0);
      renderAnalytics();
      return;
    }

    if (empty) empty.classList.add('hidden');

    clampCurrentPage(cache.length);
    var pageItems = cache.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

    if (expandedId && !pageItems.some(function(pub) { return pub._id === expandedId; })) {
      expandedId = null;
    }

    var rows = pageItems.map(function(pub) {
      var id = pub._id;
      var isExpanded = expandedId === id;
      var mainRow = '<tr class="pub-row" data-id="' + escapeAttr(id) + '">' +
        '<td class="pub-datetime">' + escapeHtml(formatDateTime(pub.dataPublicacao)) + '</td>' +
        '<td>' + renderApiTags(pub.apis) + '</td>' +
        '<td class="pub-publisher">' + escapeHtml(pub.publicadoPor) + '</td>' +
        '<td class="pub-col-actions">' +
          '<div class="pub-actions">' +
            '<button type="button" class="pub-expand-btn' + (isExpanded ? ' expanded' : '') + '" ' +
              'data-expand-id="' + escapeAttr(id) + '" title="Ver tarefas vinculadas" aria-expanded="' + isExpanded + '">' +
              u().icon('chevronRight', 16) +
            '</button>' +
            '<button type="button" class="pub-edit-btn" data-edit-id="' + escapeAttr(id) + '" title="Editar publicação">' +
              u().icon('edit', 15) +
            '</button>' +
            '<button type="button" class="pub-delete-btn" data-delete-id="' + escapeAttr(id) + '" title="Excluir publicação">' +
              u().icon('trash', 15) +
            '</button>' +
          '</div>' +
        '</td>' +
        '</tr>';

      var detailRow = isExpanded
        ? '<tr class="pub-detail-row" data-detail-id="' + escapeAttr(id) + '">' +
            '<td colspan="4"><div class="pub-subtable-wrap">' + renderSubtable(pub.tarefas) + '</div></td>' +
          '</tr>'
        : '';

      return mainRow + detailRow;
    }).join('');

    wrap.innerHTML = '<table class="pub-table">' +
      '<thead><tr>' +
        '<th>Data e hora</th>' +
        '<th>APIs publicadas</th>' +
        '<th>Publicado por</th>' +
        '<th class="pub-col-actions">Ações</th>' +
      '</tr></thead>' +
      '<tbody>' + rows + '</tbody></table>';

    u().applyIcons();
    u().bindLinks(wrap);
    renderPagination(cache.length);
    renderAnalytics();
  }

  function loadList() {
    return u().request('/publicacoes').then(function(data) {
      cache = data || [];
      clampCurrentPage(cache.length);
      renderTable();
      return cache;
    });
  }

  function buildTipoOptions(selected) {
    return tiposApi.map(function(t) {
      return '<option value="' + escapeAttr(t) + '"' + (t === selected ? ' selected' : '') + '>' +
        escapeHtml(t) + '</option>';
    }).join('');
  }

  function createApiRow(data) {
    data = data || {};
    var row = document.createElement('div');
    row.className = 'pub-dynamic-row apis-row';
    row.innerHTML =
      '<div><label>Nome da API</label><input type="text" class="input pub-api-nome" placeholder="Ex: VendaERP.API" value="' + escapeAttr(data.nome || '') + '"></div>' +
      '<div><label>Versão</label><input type="text" class="input pub-api-versao" placeholder="Ex: 1.2.3" value="' + escapeAttr(data.versao || '') + '"></div>' +
      '<div><label>Tipo</label><select class="input pub-api-tipo">' + buildTipoOptions(data.tipo || 'Sistema') + '</select></div>' +
      '<button type="button" class="pub-row-remove" title="Remover API">' + u().icon('trash', 15) + '</button>';
    return row;
  }

  function createTarefaRow(data) {
    data = data || {};
    var row = document.createElement('div');
    row.className = 'pub-dynamic-row tarefas-row';
    row.innerHTML =
      '<div><label>Nome da tarefa</label><input type="text" class="input pub-tarefa-nome" placeholder="Ex: Deploy produção" value="' + escapeAttr(data.nome || '') + '"></div>' +
      '<div><label>Link tarefa</label><input type="url" class="input pub-tarefa-link" placeholder="https://..." value="' + escapeAttr(data.linkTarefa || '') + '"></div>' +
      '<div><label>Link PR</label><input type="url" class="input pub-tarefa-pr" placeholder="https://github.com/..." value="' + escapeAttr(data.linkPR || '') + '"></div>' +
      '<button type="button" class="pub-row-remove" title="Remover tarefa">' + u().icon('trash', 15) + '</button>';
    return row;
  }

  function resetApisList(apis) {
    var list = $('pub-apis-list');
    if (!list) return;
    list.innerHTML = '';
    var items = apis && apis.length ? apis : [{}];
    items.forEach(function(api) {
      list.appendChild(createApiRow(api));
    });
  }

  function resetTarefasList(tarefas) {
    var list = $('pub-tarefas-list');
    if (!list) return;
    list.innerHTML = '';
    var items = tarefas && tarefas.length ? tarefas : [{}];
    items.forEach(function(t) {
      list.appendChild(createTarefaRow(t));
    });
  }

  function setModalMode(isEdit) {
    var title = $('pub-modal-title');
    var btn = $('pub-submit-btn');
    if (title) title.textContent = isEdit ? 'Editar publicação' : 'Registrar publicação';
    if (btn) btn.textContent = isEdit ? 'Salvar alterações' : 'Registrar publicação';
  }

  function openModal() {
    editingId = null;
    $('form-publicacao').reset();
    $('pub-data').value = toDatetimeLocalValue(new Date());
    resetApisList();
    resetTarefasList();
    setModalMode(false);
    u().openModal('modal-publicacao');
    u().applyIcons();
  }

  function openModalForEdit(id) {
    var pub = cache.find(function(p) { return p._id === id; });
    if (!pub) {
      u().showToast('Publicação não encontrada', true);
      return;
    }

    editingId = id;
    $('form-publicacao').reset();
    $('pub-data').value = toDatetimeLocalValue(pub.dataPublicacao);
    $('pub-publicado-por').value = pub.publicadoPor || '';
    resetApisList(pub.apis);
    resetTarefasList(pub.tarefas);
    setModalMode(true);
    u().openModal('modal-publicacao');
    u().applyIcons();
  }

  function collectApis() {
    var list = $('pub-apis-list');
    if (!list) return [];
    return Array.prototype.slice.call(list.querySelectorAll('.pub-dynamic-row')).map(function(row) {
      return {
        nome: (row.querySelector('.pub-api-nome').value || '').trim(),
        versao: (row.querySelector('.pub-api-versao').value || '').trim(),
        tipo: row.querySelector('.pub-api-tipo').value
      };
    }).filter(function(a) { return a.nome && a.versao; });
  }

  function collectTarefas() {
    var list = $('pub-tarefas-list');
    if (!list) return [];
    return Array.prototype.slice.call(list.querySelectorAll('.pub-dynamic-row')).map(function(row) {
      return {
        nome: (row.querySelector('.pub-tarefa-nome').value || '').trim(),
        linkTarefa: (row.querySelector('.pub-tarefa-link').value || '').trim(),
        linkPR: (row.querySelector('.pub-tarefa-pr').value || '').trim()
      };
    }).filter(function(t) { return t.nome; });
  }

  function submitForm(e) {
    e.preventDefault();

    var dataPublicacao = $('pub-data').value;
    var publicadoPor = ($('pub-publicado-por').value || '').trim();
    var apis = collectApis();
    var tarefas = collectTarefas();

    if (!dataPublicacao) {
      u().showToast('Informe a data e hora da publicação', true);
      return;
    }
    if (!publicadoPor) {
      u().showToast('Informe quem publicou', true);
      return;
    }
    if (!apis.length) {
      u().showToast('Adicione ao menos uma API com nome e versão', true);
      return;
    }

    var btn = $('pub-submit-btn');
    var isEdit = !!editingId;
    btn.disabled = true;
    btn.textContent = 'Salvando...';

    var payload = {
      dataPublicacao: dataPublicacao,
      publicadoPor: publicadoPor,
      apis: apis,
      tarefas: tarefas
    };

    u().request(isEdit ? '/publicacoes/' + editingId : '/publicacoes', {
      method: isEdit ? 'PUT' : 'POST',
      body: payload
    }).then(function() {
      u().closeModal('modal-publicacao');
      editingId = null;
      if (!isEdit) {
        currentPage = 1;
        expandedId = null;
      }
      u().showToast(isEdit ? 'Publicação atualizada com sucesso' : 'Publicação registrada com sucesso');
      return loadList();
    }).catch(function(err) {
      u().showToast(err.message || 'Erro ao salvar publicação', true);
    }).finally(function() {
      btn.disabled = false;
      setModalMode(!!editingId);
    });
  }

  function onTableClick(e) {
    var editBtn = e.target.closest('.pub-edit-btn');
    if (editBtn) {
      var editId = editBtn.getAttribute('data-edit-id');
      if (editId) openModalForEdit(editId);
      return;
    }

    var deleteBtn = e.target.closest('.pub-delete-btn');
    if (deleteBtn) {
      var deleteId = deleteBtn.getAttribute('data-delete-id');
      if (!deleteId || !confirm('Excluir esta publicação? Esta ação não pode ser desfeita.')) return;
      deleteBtn.disabled = true;
      u().request('/publicacoes/' + deleteId, { method: 'DELETE' })
        .then(function() {
          if (expandedId === deleteId) expandedId = null;
          var remaining = cache.length - 1;
          if (remaining > 0 && (currentPage - 1) * PAGE_SIZE >= remaining) {
            currentPage = Math.max(1, currentPage - 1);
          }
          u().showToast('Publicação excluída');
          return loadList();
        })
        .catch(function(err) {
          u().showToast(err.message || 'Erro ao excluir publicação', true);
          deleteBtn.disabled = false;
        });
      return;
    }

    var btn = e.target.closest('.pub-expand-btn');
    if (!btn) return;
    var id = btn.getAttribute('data-expand-id');
    if (!id) return;
    expandedId = expandedId === id ? null : id;
    renderTable();
  }

  function onPaginationClick(e) {
    var pageBtn = e.target.closest('.pub-page-num');
    if (pageBtn) {
      var page = parseInt(pageBtn.getAttribute('data-page'), 10);
      if (page) goToPage(page);
      return;
    }

    if (e.target.closest('#pub-page-prev')) {
      goToPage(currentPage - 1);
      return;
    }

    if (e.target.closest('#pub-page-next')) {
      goToPage(currentPage + 1);
    }
  }

  function onDynamicListClick(e) {
    var removeBtn = e.target.closest('.pub-row-remove');
    if (!removeBtn) return;
    var row = removeBtn.closest('.pub-dynamic-row');
    var list = row && row.parentElement;
    if (!row || !list) return;
    if (list.querySelectorAll('.pub-dynamic-row').length <= 1) {
      u().showToast('Mantenha ao menos uma linha', true);
      return;
    }
    row.remove();
  }

  function onPeriodClick(e) {
    var btn = e.target.closest('.pub-period-btn');
    if (!btn) return;
    var days = parseInt(btn.getAttribute('data-period'), 10);
    if (!days || days === chartPeriod) return;
    chartPeriod = days;
    document.querySelectorAll('.pub-period-btn').forEach(function(el) {
      el.classList.toggle('active', el === btn);
    });
    renderAnalytics();
  }

  function init() {
    var btnPublicar = $('btn-publicar');
    if (btnPublicar) btnPublicar.addEventListener('click', openModal);

    var form = $('form-publicacao');
    if (form) form.addEventListener('submit', submitForm);

    var apisList = $('pub-apis-list');
    if (apisList) {
      apisList.addEventListener('click', onDynamicListClick);
      resetApisList();
    }

    var tarefasList = $('pub-tarefas-list');
    if (tarefasList) {
      tarefasList.addEventListener('click', onDynamicListClick);
      resetTarefasList();
    }

    var btnAddApi = $('pub-add-api');
    if (btnAddApi) {
      btnAddApi.addEventListener('click', function() {
        apisList.appendChild(createApiRow());
        u().applyIcons();
      });
    }

    var btnAddTarefa = $('pub-add-tarefa');
    if (btnAddTarefa) {
      btnAddTarefa.addEventListener('click', function() {
        tarefasList.appendChild(createTarefaRow());
        u().applyIcons();
      });
    }

    var wrap = $('pub-table-wrap');
    if (wrap) wrap.addEventListener('click', onTableClick);

    var pagination = $('pub-pagination');
    if (pagination) pagination.addEventListener('click', onPaginationClick);

    var periodFilters = document.querySelector('.pub-period-filters');
    if (periodFilters) periodFilters.addEventListener('click', onPeriodClick);
  }

  function refresh() {
    return loadList();
  }

  window.PublicacoesApp = { init: init, refresh: refresh };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
