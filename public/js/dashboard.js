(function() {
  'use strict';

  var MESES = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];

  var TIPO_CORES = [
    '#3b82f6', '#10b981', '#f59e0b', '#ef4444',
    '#a855f7', '#ec4899', '#14b8a6', '#f97316'
  ];

  var charts = {
    resumo: null,
    porTipo: null,
    comparativo: null
  };

  function u() { return window.MCUtils; }

  function tipoColor(index) {
    return TIPO_CORES[index % TIPO_CORES.length];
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

  function verticalGradient(chart, color, topAlpha, bottomAlpha) {
    var ctx = chart.ctx;
    var area = chart.chartArea;
    if (!area) return hexToRgba(color, topAlpha);
    var g = ctx.createLinearGradient(0, area.top, 0, area.bottom);
    g.addColorStop(0, hexToRgba(color, topAlpha));
    g.addColorStop(1, hexToRgba(color, bottomAlpha));
    return g;
  }

  function chartDefaults() {
    Chart.defaults.color = '#8b90a0';
    Chart.defaults.borderColor = 'rgba(45, 51, 72, 0.5)';
    Chart.defaults.font.family = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    Chart.defaults.font.size = 11;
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

  function animateValue(el, end, duration) {
    var start = parseInt(el.textContent, 10) || 0;
    if (start === end) {
      el.textContent = end;
      return;
    }
    var startTime = null;
    function step(ts) {
      if (!startTime) startTime = ts;
      var p = Math.min((ts - startTime) / duration, 1);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(start + (end - start) * eased);
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function populatePeriodFilters() {
    var mesSelect = document.getElementById('dash-mes');
    var anoSelect = document.getElementById('dash-ano');
    var now = new Date();
    var currentMes = now.getMonth() + 1;
    var currentAno = now.getFullYear();

    if (!mesSelect.options.length) {
      mesSelect.innerHTML = MESES.map(function(nome, i) {
        return '<option value="' + (i + 1) + '">' + nome + '</option>';
      }).join('');

      var anos = [];
      for (var y = currentAno; y >= currentAno - 3; y--) anos.push(y);
      anoSelect.innerHTML = anos.map(function(y) {
        return '<option value="' + y + '">' + y + '</option>';
      }).join('');
    }

    mesSelect.value = currentMes;
    anoSelect.value = currentAno;
  }

  function getSelectedPeriod() {
    return {
      mes: parseInt(document.getElementById('dash-mes').value, 10),
      ano: parseInt(document.getElementById('dash-ano').value, 10)
    };
  }

  function destroyCharts() {
    Object.keys(charts).forEach(function(key) {
      if (charts[key]) {
        charts[key].destroy();
        charts[key] = null;
      }
    });
  }

  function renderLegendResumo(resumo) {
    var total = resumo.concluidas + resumo.pendentes;
    var items = [
      { label: 'Concluídas', value: resumo.concluidas, color: '#22c55e' },
      { label: 'Pendentes', value: resumo.pendentes, color: '#f59e0b' }
    ];

    document.getElementById('dash-legend-resumo').innerHTML = items.map(function(item) {
      var pct = total ? Math.round((item.value / total) * 100) : 0;
      return '<div class="dash-legend-item">' +
        '<span class="dash-legend-dot" style="background:' + item.color + ';color:' + item.color + '"></span>' +
        '<span class="dash-legend-text">' + item.label + '</span>' +
        '<span class="dash-legend-val">' + item.value +
          '<span class="dash-legend-pct">(' + pct + '%)</span>' +
        '</span>' +
      '</div>';
    }).join('');
  }

  function buildResumoChart(resumo) {
    var ctx = document.getElementById('chart-resumo');
    var hasData = resumo.concluidas + resumo.pendentes > 0;

    charts.resumo = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: ['Concluídas', 'Pendentes'],
        datasets: [{
          data: hasData ? [resumo.concluidas, resumo.pendentes] : [1, 1],
          backgroundColor: hasData
            ? [hexToRgba('#22c55e', 0.9), hexToRgba('#f59e0b', 0.9)]
            : ['rgba(45, 51, 72, 0.35)', 'rgba(45, 51, 72, 0.2)'],
          borderColor: hasData ? ['#22c55e', '#f59e0b'] : ['rgba(45, 51, 72, 0.5)', 'rgba(45, 51, 72, 0.35)'],
          borderWidth: 2,
          hoverOffset: 10,
          spacing: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '68%',
        animation: {
          animateRotate: true,
          animateScale: true,
          duration: 1000,
          easing: 'easeOutQuart'
        },
        plugins: {
          legend: { display: false },
          tooltip: Object.assign({}, tooltipStyle(), {
            callbacks: {
              label: function(tip) {
                if (!hasData) return 'Sem tarefas no período';
                var sum = resumo.concluidas + resumo.pendentes;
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

  function buildPorTipoChart(porTipo) {
    var ctx = document.getElementById('chart-por-tipo');
    var hasData = porTipo.length > 0;
    var labels = hasData ? porTipo.map(function(t) { return t.nome; }) : ['Sem dados'];
    var values = hasData ? porTipo.map(function(t) { return t.total; }) : [1];
    var colors = hasData
      ? porTipo.map(function(t) { return tipoColor(t.cor || 0); })
      : ['#2d3348'];

    charts.porTipo = new Chart(ctx, {
      type: 'polarArea',
      data: {
        labels: labels,
        datasets: [{
          data: values,
          backgroundColor: colors.map(function(c) { return hexToRgba(c, hasData ? 0.72 : 0.25); }),
          borderColor: colors.map(function(c) { return hexToRgba(c, hasData ? 1 : 0.4); }),
          borderWidth: 2,
          hoverBorderWidth: 3
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: {
          animateRotate: true,
          animateScale: true,
          duration: 1200,
          easing: 'easeOutQuart',
          delay: function(ctx) { return hasData ? ctx.dataIndex * 60 : 0; }
        },
        plugins: {
          legend: {
            display: hasData && labels.length <= 6,
            position: 'bottom',
            labels: {
              boxWidth: 8,
              boxHeight: 8,
              padding: 8,
              font: { size: 10 }
            }
          },
          tooltip: Object.assign({}, tooltipStyle(), {
            callbacks: {
              label: function(tip) {
                if (!hasData) return 'Nenhuma tarefa neste período';
                var item = porTipo[tip.dataIndex];
                var lines = [tip.label + ': ' + tip.raw + ' tarefa(s)'];
                if (item) {
                  lines.push('✓ ' + item.concluidas + ' concluídas · ○ ' + item.pendentes + ' pendentes');
                }
                return lines;
              }
            }
          })
        },
        scales: {
          r: {
            beginAtZero: true,
            grid: { color: 'rgba(45, 51, 72, 0.45)' },
            angleLines: { color: 'rgba(45, 51, 72, 0.35)' },
            ticks: {
              display: false,
              backdropColor: 'transparent'
            }
          }
        },
        onHover: hoverCursor
      }
    });
  }

  function buildComparativoChart(comparativo) {
    var ctx = document.getElementById('chart-comparativo');
    var labels = comparativo.map(function(m) { return m.label; });
    var concluidas = comparativo.map(function(m) { return m.concluidas; });
    var taxas = comparativo.map(function(m) { return m.taxa; });
    var barBaseColors = comparativo.map(function(m) {
      return m.atual ? '#facc15' : '#4f8cff';
    });

    charts.comparativo = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [
          {
            type: 'bar',
            label: 'Concluídas',
            data: concluidas,
            backgroundColor: function(context) {
              var m = comparativo[context.dataIndex];
              var color = m && m.atual ? '#facc15' : '#4f8cff';
              return verticalGradient(context.chart, color, m && m.atual ? 0.95 : 0.75, 0.25);
            },
            borderColor: barBaseColors,
            borderWidth: function(context) {
              return comparativo[context.dataIndex] && comparativo[context.dataIndex].atual ? 2 : 1;
            },
            borderRadius: { topLeft: 6, topRight: 6 },
            borderSkipped: false,
            barPercentage: 0.55,
            categoryPercentage: 0.7,
            yAxisID: 'y',
            order: 2
          },
          {
            type: 'line',
            label: 'Taxa %',
            data: taxas,
            borderColor: '#22c55e',
            backgroundColor: function(context) {
              var chart = context.chart;
              var area = chart.chartArea;
              if (!area) return 'rgba(34, 197, 94, 0.08)';
              var g = chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
              g.addColorStop(0, 'rgba(34, 197, 94, 0.25)');
              g.addColorStop(1, 'rgba(34, 197, 94, 0)');
              return g;
            },
            borderWidth: 2.5,
            pointRadius: comparativo.map(function(m) { return m.atual ? 6 : 4; }),
            pointHoverRadius: 8,
            pointBackgroundColor: comparativo.map(function(m) {
              return m.atual ? '#facc15' : '#22c55e';
            }),
            pointBorderColor: '#0f1117',
            pointBorderWidth: 2,
            tension: 0.4,
            fill: true,
            yAxisID: 'y1',
            order: 1
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        animation: {
          duration: 1100,
          easing: 'easeOutQuart',
          delay: function(ctx) {
            return ctx.type === 'data' && ctx.datasetIndex === 0 ? ctx.dataIndex * 70 : 0;
          }
        },
        layout: {
          padding: { top: 4, right: 4, bottom: 0, left: 0 }
        },
        plugins: {
          legend: {
            position: 'bottom',
            align: 'center',
            labels: {
              boxWidth: 10,
              boxHeight: 10,
              padding: 12,
              font: { size: 10 },
              usePointStyle: true,
              pointStyle: 'circle'
            }
          },
          tooltip: Object.assign({}, tooltipStyle(), {
            callbacks: {
              label: function(tip) {
                if (tip.datasetIndex === 0) {
                  return 'Concluídas: ' + tip.raw;
                }
                return 'Taxa: ' + tip.raw + '%';
              },
              afterBody: function(items) {
                var idx = items[0].dataIndex;
                var m = comparativo[idx];
                if (!m) return '';
                var lines = ['Total no mês: ' + m.total];
                if (m.atual) lines.push('★ Período selecionado');
                return lines;
              }
            }
          })
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { font: { size: 10 }, maxRotation: 0 }
          },
          y: {
            position: 'left',
            beginAtZero: true,
            grid: { color: 'rgba(45, 51, 72, 0.35)' },
            ticks: { stepSize: 1, precision: 0, font: { size: 10 }, padding: 4 },
            border: { display: false }
          },
          y1: {
            position: 'right',
            beginAtZero: true,
            max: 100,
            grid: { drawOnChartArea: false },
            ticks: {
              font: { size: 10 },
              padding: 4,
              maxTicksLimit: 5,
              callback: function(v) { return v + '%'; }
            },
            border: { display: false }
          }
        },
        onHover: hoverCursor
      }
    });
  }

  function updateUI(data) {
    document.getElementById('dash-period-label').textContent = data.periodo.label;

    animateValue(document.getElementById('dash-val-total'), data.resumo.total, 700);
    animateValue(document.getElementById('dash-val-concluidas'), data.resumo.concluidas, 700);
    animateValue(document.getElementById('dash-val-pendentes'), data.resumo.pendentes, 700);
    animateValue(document.getElementById('dash-donut-total'), data.resumo.total, 700);

    renderLegendResumo(data.resumo);

    destroyCharts();
    chartDefaults();
    buildResumoChart(data.resumo);
    buildPorTipoChart(data.porTipo);
    buildComparativoChart(data.comparativoMensal);
  }

  function loadDashboard() {
    var p = getSelectedPeriod();
    var url = '/dashboard?mes=' + p.mes + '&ano=' + p.ano;

    return u().request(url).then(function(data) {
      updateUI(data);
    }).catch(function(err) {
      u().showToast(err.message, true);
    });
  }

  function initFilters() {
    populatePeriodFilters();

    document.getElementById('dash-mes').addEventListener('change', loadDashboard);
    document.getElementById('dash-ano').addEventListener('change', loadDashboard);
  }

  function init() {
    if (typeof Chart === 'undefined') {
      console.error('Chart.js não carregado');
      return;
    }
    chartDefaults();
    initFilters();
    loadDashboard();
  }

  function refresh() {
    loadDashboard();
  }

  window.DashboardApp = { init: init, refresh: refresh };
})();
