(function() {
  'use strict';

  var POLL_INTERVAL = 15000;
  var ALERT_DURATION = 10000;
  var sentKeys = {};
  var pollTimer = null;
  var audioCtx = null;
  var isPlaying = false;
  var alertMinutes = [15, 10];

  function u() {
    return window.MCUtils;
  }

  function formatMinutesLabel(minutes) {
    if (minutes >= 60 && minutes % 60 === 0) {
      var h = minutes / 60;
      return h === 1 ? '1 hora' : h + ' horas';
    }
    return minutes + ' minutos';
  }

  function loadSentKeys() {
    try {
      var stored = sessionStorage.getItem('reminder_sent');
      if (stored) sentKeys = JSON.parse(stored);
    } catch (e) {
      sentKeys = {};
    }
  }

  function saveSentKeys() {
    try {
      sessionStorage.setItem('reminder_sent', JSON.stringify(sentKeys));
    } catch (e) {}
  }

  function wasSent(id, minutes) {
    return !!sentKeys[id + '-' + minutes];
  }

  function markSent(id, minutes) {
    sentKeys[id + '-' + minutes] = true;
    saveSentKeys();
  }

  function loadAlertConfig() {
    if (!u()) return Promise.resolve();
    return u().request('/settings').then(function(settings) {
      var cfg = settings.agendamentoAlertas || {};
      if (Array.isArray(cfg.alertasApp) && cfg.alertasApp.length) {
        alertMinutes = cfg.alertasApp.slice().sort(function(a, b) { return b - a; });
      }
    }).catch(function() {});
  }

  function getAudioContext() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    return audioCtx;
  }

  function unlockAudio() {
    var ctx = getAudioContext();
    if (ctx.state === 'suspended') {
      ctx.resume();
    }
  }

  function playAlertSound() {
    if (isPlaying) return;
    isPlaying = true;

    var ctx = getAudioContext();
    var start = ctx.currentTime;
    var total = 10;

    function beep(time, freq, len, vol) {
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, time);
      osc.connect(gain);
      gain.connect(ctx.destination);
      gain.gain.setValueAtTime(0, time);
      gain.gain.linearRampToValueAtTime(vol, time + 0.02);
      gain.gain.setValueAtTime(vol, time + len - 0.05);
      gain.gain.linearRampToValueAtTime(0, time + len);
      osc.start(time);
      osc.stop(time + len + 0.01);
    }

    for (var i = 0; i < 20; i++) {
      var t = start + i * 0.5;
      beep(t, i % 2 === 0 ? 1046 : 784, 0.4, 0.35);
    }

    var sirenOsc = ctx.createOscillator();
    var sirenGain = ctx.createGain();
    sirenOsc.type = 'sawtooth';
    sirenOsc.connect(sirenGain);
    sirenGain.connect(ctx.destination);
    sirenGain.gain.setValueAtTime(0, start + 2);
    sirenGain.gain.linearRampToValueAtTime(0.25, start + 2.1);
    sirenGain.gain.setValueAtTime(0.25, start + total - 0.2);
    sirenGain.gain.linearRampToValueAtTime(0, start + total);

    sirenOsc.frequency.setValueAtTime(600, start + 2);
    sirenOsc.frequency.linearRampToValueAtTime(1200, start + 4);
    sirenOsc.frequency.linearRampToValueAtTime(600, start + 6);
    sirenOsc.frequency.linearRampToValueAtTime(1200, start + 8);
    sirenOsc.frequency.linearRampToValueAtTime(800, start + total);
    sirenOsc.start(start + 2);
    sirenOsc.stop(start + total);

    setTimeout(function() {
      isPlaying = false;
    }, total * 1000 + 200);
  }

  function formatTime(iso) {
    var dt = new Date(iso);
    var h = dt.getHours();
    var m = dt.getMinutes();
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }

  function showAlertBanner(evento, minutesLeft) {
    var banner = document.getElementById('reminder-banner');
    if (!banner) return;

    var title = document.getElementById('reminder-title');
    var msg = document.getElementById('reminder-message');
    var time = document.getElementById('reminder-time');
    var label = formatMinutesLabel(minutesLeft);

    title.textContent = 'Agendamento em ' + label + '!';
    msg.textContent = evento.titulo;
    time.textContent = 'Horário: ' + formatTime(evento.dataHora);

    banner.classList.remove('hidden');
    banner.classList.add('reminder-pulse');

    if (window.Notification && Notification.permission === 'granted') {
      new Notification('Agendamento em ' + label, {
        body: evento.titulo + ' — ' + formatTime(evento.dataHora),
        icon: '/favicon.ico'
      });
    }

    clearTimeout(banner._hideTimer);
    banner._hideTimer = setTimeout(function() {
      banner.classList.add('hidden');
      banner.classList.remove('reminder-pulse');
    }, ALERT_DURATION);
  }

  function triggerAlert(evento, minutesLeft) {
    markSent(evento._id, minutesLeft);
    playAlertSound();
    showAlertBanner(evento, minutesLeft);
    if (u()) u().showToast('Agendamento em ' + formatMinutesLabel(minutesLeft) + ': ' + evento.titulo);
  }

  function checkReminders() {
    if (!u() || !alertMinutes.length) return;

    u().request('/agendamentos/alertas').then(function(events) {
      var now = Date.now();

      events.forEach(function(ev) {
        var diff = new Date(ev.dataHora).getTime() - now;
        if (diff <= 0) return;

        var minsLeft = Math.floor(diff / 60000);

        for (var i = 0; i < alertMinutes.length; i++) {
          var target = alertMinutes[i];
          if (minsLeft === target && !wasSent(ev._id, target)) {
            triggerAlert(ev, target);
          }
        }
      });
    }).catch(function() {});
  }

  function requestNotificationPermission() {
    if (window.Notification && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }

  function initReminders() {
    loadSentKeys();
    loadAlertConfig().then(function() {
      checkReminders();
    });

    pollTimer = setInterval(function() {
      checkReminders();
    }, POLL_INTERVAL);

    setInterval(function() {
      loadAlertConfig();
    }, 60000);

    document.addEventListener('click', unlockAudio, { once: true });
    document.addEventListener('keydown', unlockAudio, { once: true });

    setTimeout(requestNotificationPermission, 2000);

    var closeBtn = document.getElementById('reminder-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', function() {
        var banner = document.getElementById('reminder-banner');
        banner.classList.add('hidden');
        banner.classList.remove('reminder-pulse');
      });
    }
  }

  window.ReminderApp = {
    init: initReminders,
    check: checkReminders,
    reloadConfig: loadAlertConfig
  };
})();
