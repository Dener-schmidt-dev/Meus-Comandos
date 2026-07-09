(function() {
  'use strict';

  var activeTab = 'backup';
  var lastGoogleStatus = null;

  function u() {
    return window.MCUtils;
  }

  function setTab(tab) {
    activeTab = tab;
    document.querySelectorAll('.settings-tab').forEach(function(btn) {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === tab);
    });
    document.getElementById('settings-panel-backup').classList.toggle('hidden', tab !== 'backup');
    document.getElementById('settings-panel-backup').classList.toggle('active', tab === 'backup');
    document.getElementById('settings-panel-agendamento').classList.toggle('hidden', tab !== 'agendamento');
    document.getElementById('settings-panel-agendamento').classList.toggle('active', tab === 'agendamento');
    document.getElementById('settings-panel-conectar').classList.toggle('hidden', tab !== 'conectar');
    document.getElementById('settings-panel-conectar').classList.toggle('active', tab === 'conectar');
    if (tab === 'conectar') loadConnectSettings();
    if (tab === 'agendamento') loadAgendamentoSettings();
    if (tab === 'backup') loadBackupSettings();
  }

  function formatSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function loadBackupSettings() {
    return Promise.all([
      u().request('/settings'),
      u().request('/backups/uploads-info').catch(function() { return null; }),
      u().request('/settings/google/status').catch(function() { return {}; })
    ]).then(function(results) {
      var settings = results[0];
      var uploadsInfo = results[1];
      var googleStatus = results[2] || {};
      var includeEl = document.getElementById('backup-include-uploads');
      if (includeEl) {
        includeEl.checked = settings.googleDrive.includeUploadsOnBackup !== false;
      }
      var sizeEl = document.getElementById('backup-uploads-size');
      if (sizeEl && uploadsInfo) {
        if (uploadsInfo.empty) {
          sizeEl.textContent = 'Pasta uploads/ vazia — nenhum arquivo para incluir no ZIP.';
        } else {
          sizeEl.textContent = 'Pasta uploads/: ' + uploadsInfo.fileCount + ' arquivo(s), ' + uploadsInfo.sizeLabel +
            (uploadsInfo.size > 100 * 1024 * 1024 ? ' (backup pode demorar)' : '') +
            (uploadsInfo.size > 2 * 1024 * 1024 * 1024 ? ' — acima do limite de 2 GB para ZIP' : '');
        }
      }
      updateDriveStatusCard(googleStatus);
    }).catch(function() {});
  }

  function loadBackups() {
    return u().request('/backups').then(function(data) {
      var container = document.getElementById('backups-list');
      var empty = document.getElementById('backups-empty');
      var countEl = document.getElementById('backup-count');
      var labelEl = document.getElementById('backup-history-label');

      if (countEl) countEl.textContent = data.length ? data.length : '0';
      if (labelEl) labelEl.textContent = data.length ? data.length + ' arquivo(s)' : '';

      if (!data.length) {
        container.innerHTML = '';
        empty.classList.remove('hidden');
        return;
      }

      empty.classList.add('hidden');
      container.innerHTML = data.map(function(b, index) {
        var isLatest = index === 0;
        var date = new Date(b.createdAt);
        var dateStr = date.toLocaleDateString('pt-BR');
        var timeStr = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        var size = formatSize(b.size);
        var uploadsBadge = b.hasUploadsZip
          ? '<span class="backup-badge backup-badge-uploads">+ ZIP ' + formatSize(b.uploadsZipSize) + '</span>'
          : '';
        return '<div class="backup-item' + (isLatest ? ' backup-item-latest' : '') + '">' +
          '<div class="backup-item-icon">' + u().ICONS.save + '</div>' +
          '<div class="backup-item-info">' +
            '<div class="backup-item-name">' + u().escapeHtml(b.filename) +
              (isLatest ? '<span class="backup-badge">Mais recente</span>' : '') +
              uploadsBadge +
            '</div>' +
            '<div class="backup-item-meta">' +
              '<span class="backup-meta-item">' + u().ICONS.calendar + ' ' + dateStr + ' às ' + timeStr + '</span>' +
              '<span class="backup-meta-item">' + u().ICONS.folder + ' ' + size + '</span>' +
            '</div>' +
          '</div>' +
          '<div class="backup-item-actions">' +
            '<button class="btn btn-restore" data-file="' + u().escapeAttr(b.filename) + '" title="Restaurar backup">' +
              u().ICONS.restore + ' Restaurar' +
            '</button>' +
            '<button class="btn btn-secondary btn-restore-uploads" data-file="' + u().escapeAttr(b.filename) + '" title="Restaurar só uploads">' +
              'Uploads' +
            '</button>' +
          '</div>' +
        '</div>';
      }).join('');

      container.querySelectorAll('.btn-restore').forEach(function(btn) {
        btn.addEventListener('click', function() {
          var file = btn.getAttribute('data-file');
          if (!confirm('Restaurar o backup "' + file + '"?\n\nOs dados atuais do banco serão substituídos.')) return;
          var restoreUploads = confirm('Também restaurar a pasta uploads/ (tutoriais e arquivos)?\n\nOK = sim · Cancelar = só banco de dados');
          var restoreSettings = confirm('Restaurar configurações (settings.json e tokens Google)?\n\nOK = sim · Cancelar = manter configurações atuais');
          btn.disabled = true;
          u().request('/backups/restore/' + encodeURIComponent(file), {
            method: 'POST',
            body: { restoreUploads: restoreUploads, restoreSettings: restoreSettings, fromDrive: true }
          })
            .then(function(res) {
              var msg = 'Backup restaurado!';
              if (res.restored && res.restored.uploads && res.restored.uploads.error) {
                msg += ' Uploads: ' + res.restored.uploads.error;
                u().showToast(msg, true);
              } else if (restoreUploads && res.restored && res.restored.uploads) {
                msg += ' Uploads restaurados (' + (res.restored.uploads.source || 'ok') + ').';
                u().showToast(msg);
              } else {
                u().showToast(msg);
              }
              if (window.MCUtils && window.MCUtils.reloadAfterRestore) {
                window.MCUtils.reloadAfterRestore();
              }
              loadBackups();
              loadBackupSettings();
            })
            .catch(function(err) { u().showToast(err.message, true); })
            .then(function() { btn.disabled = false; });
        });
      });

      container.querySelectorAll('.btn-restore-uploads').forEach(function(btn) {
        btn.addEventListener('click', function() {
          var file = btn.getAttribute('data-file');
          if (!confirm('Restaurar apenas uploads/ do backup "' + file + '"?\n\nTutoriais e arquivos atuais serão substituídos. Busca ZIP local ou no Drive.')) return;
          btn.disabled = true;
          u().request('/backups/restore-uploads/' + encodeURIComponent(file), {
            method: 'POST',
            body: { fromDrive: true }
          })
            .then(function(res) {
              u().showToast('Uploads restaurados (' + (res.restored.source || 'ok') + ')');
              loadBackupSettings();
            })
            .catch(function(err) { u().showToast(err.message, true); })
            .then(function() { btn.disabled = false; });
        });
      });
    });
  }

  function updateDriveStatusCard(status) {
    var el = document.getElementById('backup-drive-status');
    if (!el) return;
    el.classList.remove('settings-ok', 'settings-warn');
    if (status.tokenInvalid || status.needsReconnect) {
      el.textContent = 'Reconectar';
      el.classList.add('settings-warn');
    } else if (status.connected) {
      el.textContent = 'Ativo';
      el.classList.add('settings-ok');
    } else {
      el.textContent = 'Off';
    }
  }

  function renderIntegrationChips(status) {
    var el = document.getElementById('google-integration-chips');
    if (!el) return;
    if (!status.connected) {
      el.innerHTML = '';
      return;
    }
    var parts = (status.integrations || []).map(function(i) {
      var cls = 'google-chip';
      if (i.needsScope) cls += ' google-chip-warn';
      else if (i.active) cls += ' google-chip-on';
      else if (i.scopeOk) cls += ' google-chip-idle';
      else cls += ' google-chip-off';
      var title = i.label;
      if (i.needsScope) title += ' — reconecte para ativar';
      else if (i.active) title += ' — ativo';
      else if (i.scopeOk) title += ' — disponível';
      title += ' — clique para saber mais';
      return '<button type="button" class="' + cls + ' google-chip" data-google-integration="' + u().escapeAttr(i.id) + '" title="' + u().escapeAttr(title) + '">' + u().escapeHtml(i.label) + '</button>';
    });
    el.innerHTML = parts.join('<span class="google-chip-sep">·</span>');
  }

  function renderGoogleStatus(status) {
    lastGoogleStatus = status;
    var box = document.getElementById('gdrive-status');
    var text = document.getElementById('gdrive-status-text');
    var connectBtn = document.getElementById('btn-gdrive-connect');
    var reconnectBtn = document.getElementById('btn-gdrive-reconnect');
    var disconnectBtn = document.getElementById('btn-gdrive-disconnect');
    var lastCalEl = document.getElementById('gcal-last-sync');
    var lastTasksEl = document.getElementById('gtasks-last-sync');
    var reconnectHint = document.getElementById('google-reconnect-hint');

    renderIntegrationChips(status);

    if (status.connected) {
      box.className = 'gdrive-status gdrive-status-on';
      if (status.needsReconnect) {
        text.textContent = (status.email || 'Conta Google') + ' — reconexão necessária';
        box.className = 'gdrive-status gdrive-status-pending';
      } else {
        text.textContent = 'Conectado: ' + (status.email || 'conta Google');
      }
      connectBtn.classList.add('hidden');
      disconnectBtn.classList.remove('hidden');
      if (reconnectBtn) {
        reconnectBtn.classList.toggle('hidden', !status.needsReconnect);
      }
    } else {
      box.className = 'gdrive-status gdrive-status-off';
      text.textContent = 'Não conectado — clique em Conectar';
      connectBtn.classList.remove('hidden');
      disconnectBtn.classList.add('hidden');
      if (reconnectBtn) reconnectBtn.classList.add('hidden');
    }

    if (reconnectHint) {
      reconnectHint.classList.toggle('hidden', !status.needsReconnect);
    }

    document.getElementById('gdrive-upload-on-backup').checked =
      status.googleDrive.uploadOnBackup !== false;
    document.getElementById('gcal-sync-enabled').checked =
      status.googleCalendar.syncEnabled !== false;
    document.getElementById('gcal-sync-on-open').checked =
      status.googleCalendar.syncOnOpen !== false;
    document.getElementById('gtasks-sync-enabled').checked =
      status.googleTasks.syncEnabled !== false;
    document.getElementById('gtasks-sync-on-open').checked =
      status.googleTasks.syncOnOpen !== false;

    if (lastCalEl) {
      lastCalEl.textContent = status.googleCalendar.lastSyncAt
        ? 'Última sync agenda: ' + new Date(status.googleCalendar.lastSyncAt).toLocaleString('pt-BR')
        : '';
    }
    if (lastTasksEl) {
      lastTasksEl.textContent = status.googleTasks.lastSyncAt
        ? 'Última sync tarefas: ' + new Date(status.googleTasks.lastSyncAt).toLocaleString('pt-BR')
        : '';
    }

    var gmail = status.googleGmail || {};
    var gmailHint = document.getElementById('gmail-recipient-hint');
    var gmailDigestEl = document.getElementById('gmail-last-digest');
    if (gmailHint) {
      if (status.connected && gmail.email) {
        gmailHint.textContent = 'Destinatário: ' + gmail.email;
      } else if (status.connected) {
        gmailHint.textContent = 'Destinatário: e-mail da conta Google conectada';
      } else {
        gmailHint.textContent = 'Conecte o Google para receber notificações';
      }
    }
    if (document.getElementById('gmail-enabled')) {
      document.getElementById('gmail-enabled').checked = gmail.enabled !== false;
      document.getElementById('gmail-notify-backup').checked = gmail.notifyBackup !== false;
      document.getElementById('gmail-weekly-digest').checked = gmail.weeklyDigest !== false;
      document.getElementById('gmail-digest-day').value = String(typeof gmail.digestDay === 'number' ? gmail.digestDay : 0);
      document.getElementById('gmail-digest-hour').value = String(typeof gmail.digestHour === 'number' ? gmail.digestHour : 8);
    }
    if (gmailDigestEl) {
      gmailDigestEl.textContent = gmail.lastDigestAt
        ? 'Último resumo: ' + new Date(gmail.lastDigestAt).toLocaleString('pt-BR')
        : '';
    }

    updateDriveStatusCard(status);
  }

  function loadAgendamentoSettings() {
    return Promise.all([
      u().request('/settings'),
      u().request('/settings/google/status').catch(function() { return {}; })
    ]).then(function(results) {
      var settings = results[0];
      var google = results[1] || {};
      var alertas = settings.agendamentoAlertas || {};
      var appMins = alertas.alertasApp || [15, 10];
      var emailMins = alertas.emailMinutos || [60, 15];
      var whatsappMins = alertas.whatsappMinutos || [60, 15];
      var gmail = settings.googleGmail || {};
      var wa = settings.whatsapp || {};

      document.querySelectorAll('[data-alert-app]').forEach(function(input) {
        input.checked = appMins.indexOf(parseInt(input.value, 10)) >= 0;
      });
      document.querySelectorAll('[data-alert-email]').forEach(function(input) {
        input.checked = emailMins.indexOf(parseInt(input.value, 10)) >= 0;
      });
      document.querySelectorAll('[data-alert-whatsapp]').forEach(function(input) {
        input.checked = whatsappMins.indexOf(parseInt(input.value, 10)) >= 0;
      });

      var emailEnabled = document.getElementById('agenda-email-enabled');
      if (emailEnabled) emailEnabled.checked = gmail.notifyAgendamentos !== false;

      var waEnabled = document.getElementById('agenda-whatsapp-enabled');
      if (waEnabled) waEnabled.checked = wa.notifyAgendamentos !== false;

      var statusEl = document.getElementById('agenda-email-status');
      if (statusEl) {
        if (!google.connected) {
          statusEl.textContent = 'Conecte o Google na aba Conectar para enviar e-mails.';
        } else if (google.needsReconnect) {
          statusEl.textContent = 'Reconecte o Google para incluir o escopo Gmail.';
        } else if (google.googleGmail && google.googleGmail.email) {
          statusEl.textContent = 'E-mails serão enviados para: ' + google.googleGmail.email;
        } else if (google.email) {
          statusEl.textContent = 'E-mails serão enviados para: ' + google.email;
        } else {
          statusEl.textContent = 'E-mails serão enviados para a conta Google conectada.';
        }
      }

      var waStatusEl = document.getElementById('agenda-whatsapp-status');
      if (waStatusEl) {
        if (!wa.phone || !wa.apiKey) {
          waStatusEl.textContent = 'Configure número e API key na aba Conectar.';
        } else if (wa.enabled === false) {
          waStatusEl.textContent = 'WhatsApp desativado na aba WhatsApp.';
        } else {
          waStatusEl.textContent = 'Mensagens serão enviadas para: +' + (wa.phone || '');
        }
      }
    }).catch(function(err) {
      u().showToast(err.message, true);
    });
  }

  function collectMinuteChecks(selector) {
    var values = [];
    document.querySelectorAll(selector).forEach(function(input) {
      if (input.checked) values.push(parseInt(input.value, 10));
    });
    return values.sort(function(a, b) { return b - a; });
  }

  function saveAgendamentoAlertas(partial) {
    return saveSettings({ agendamentoAlertas: partial }).then(function() {
      if (window.ReminderApp && window.ReminderApp.reloadConfig) {
        window.ReminderApp.reloadConfig();
      }
    });
  }

  function saveAgendamentoAppAlerts() {
    var mins = collectMinuteChecks('[data-alert-app]');
    if (!mins.length) {
      u().showToast('Selecione ao menos um alerta no aplicativo', true);
      return loadAgendamentoSettings();
    }
    return saveAgendamentoAlertas({ alertasApp: mins })
      .then(function() { u().showToast('Alertas do app atualizados'); });
  }

  function saveAgendamentoEmailAlerts() {
    var mins = collectMinuteChecks('[data-alert-email]');
    if (!mins.length) {
      u().showToast('Selecione ao menos um horário de e-mail', true);
      return loadAgendamentoSettings();
    }
    return saveAgendamentoAlertas({ emailMinutos: mins })
      .then(function() { u().showToast('Horários de e-mail atualizados'); });
  }

  function saveAgendamentoWhatsappAlerts() {
    var mins = collectMinuteChecks('[data-alert-whatsapp]');
    if (!mins.length) {
      u().showToast('Selecione ao menos um horário de WhatsApp', true);
      return loadAgendamentoSettings();
    }
    return saveAgendamentoAlertas({ whatsappMinutos: mins })
      .then(function() { u().showToast('Horários de WhatsApp atualizados'); });
  }

  function loadWhatsappSettings() {
    return u().request('/settings').then(function(settings) {
      var wa = settings.whatsapp || {};
      var phoneEl = document.getElementById('whatsapp-phone');
      var keyEl = document.getElementById('whatsapp-apikey');
      var tmKeyEl = document.getElementById('whatsapp-textmebot-key');
      if (phoneEl) phoneEl.value = wa.phone || '';
      if (keyEl) keyEl.value = wa.apiKey || '';
      if (tmKeyEl) tmKeyEl.value = wa.textmebotApiKey || '';
      if (document.getElementById('whatsapp-enabled')) {
        document.getElementById('whatsapp-enabled').checked = wa.enabled !== false;
        document.getElementById('whatsapp-notify-backup').checked = wa.notifyBackup !== false;
        document.getElementById('whatsapp-weekly-digest').checked = wa.weeklyDigest !== false;
        document.getElementById('whatsapp-digest-day').value = String(typeof wa.digestDay === 'number' ? wa.digestDay : 0);
        document.getElementById('whatsapp-digest-hour').value = String(typeof wa.digestHour === 'number' ? wa.digestHour : 8);
      }
      var delayEl = document.getElementById('whatsapp-delivery-delay');
      if (delayEl) {
        delayEl.value = String(typeof wa.deliveryDelayMinutes === 'number' ? wa.deliveryDelayMinutes : 5);
      }
      var hint = document.getElementById('whatsapp-status-hint');
      if (hint) {
        if (wa.phone && wa.apiKey && wa.enabled !== false) {
          hint.textContent = 'Pronto para enviar para +' + wa.phone +
            (wa.textmebotConfigured ? ' · imagens via TextMeBot' : ' · configure TextMeBot para imagens');
          hint.classList.add('settings-ok');
        } else if (wa.phone && wa.apiKey) {
          hint.textContent = 'Configurado — ative as notificações abaixo';
          hint.classList.remove('settings-ok');
        } else {
          hint.textContent = 'Informe número e API key para ativar';
          hint.classList.remove('settings-ok');
        }
      }
      var digestEl = document.getElementById('whatsapp-last-digest');
      if (digestEl) {
        digestEl.textContent = wa.lastDigestAt
          ? 'Último resumo: ' + new Date(wa.lastDigestAt).toLocaleString('pt-BR')
          : '';
      }

      var setupDetails = document.getElementById('whatsapp-setup-details');
      if (setupDetails) {
        setupDetails.open = !(wa.phone && wa.apiKey);
      }
    }).catch(function(err) {
      u().showToast(err.message, true);
    });
  }

  function saveWhatsappSettings(partial) {
    return saveSettings({ whatsapp: partial }).then(function() {
      loadWhatsappSettings();
    });
  }

  function saveWhatsappCredentials() {
    var phone = document.getElementById('whatsapp-phone');
    var key = document.getElementById('whatsapp-apikey');
    var tmKey = document.getElementById('whatsapp-textmebot-key');
    return saveWhatsappSettings({
      phone: phone ? phone.value.trim() : '',
      apiKey: key ? key.value.trim() : '',
      textmebotApiKey: tmKey ? tmKey.value.trim() : ''
    });
  }

  function sendWhatsappTest() {
    var btn = document.getElementById('btn-whatsapp-test');
    if (btn) btn.disabled = true;
    return saveWhatsappCredentials().then(function() {
      return u().request('/settings/whatsapp/test', { method: 'POST' });
    }).then(function() {
      u().showToast('Mensagem de teste enviada — verifique o WhatsApp');
    }).catch(function(err) {
      u().showToast(err.message, true);
    }).then(function() {
      if (btn) btn.disabled = false;
    });
  }

  function sendWhatsappDigestNow() {
    var btn = document.getElementById('btn-whatsapp-digest-now');
    if (btn) btn.disabled = true;
    return u().request('/settings/whatsapp/digest-now', { method: 'POST' })
      .then(function() {
        u().showToast('Resumo semanal enviado no WhatsApp');
        loadWhatsappSettings();
      })
      .catch(function(err) { u().showToast(err.message, true); })
      .then(function() { if (btn) btn.disabled = false; });
  }

  function loadConnectSettings() {
    return u().request('/settings/google/status')
      .then(function(status) {
        renderGoogleStatus(status);
        return loadWhatsappSettings();
      })
      .catch(function(err) {
        u().showToast(err.message, true);
      });
  }

  function connectDrive() {
    u().request('/settings/google-drive/auth-url')
      .then(function(res) {
        window.location.href = res.url;
      })
      .catch(function(err) { u().showToast(err.message, true); });
  }

  function disconnectDrive() {
    if (!confirm('Desconectar a conta Google?')) return;
    u().request('/settings/google-drive/disconnect', { method: 'POST' })
      .then(function() {
        u().showToast('Conta Google desconectada');
        loadConnectSettings();
      })
      .catch(function(err) { u().showToast(err.message, true); });
  }

  function saveSettings(partial) {
    return u().request('/settings', { method: 'PUT', body: partial })
      .catch(function(err) { u().showToast(err.message, true); });
  }

  function syncTasksNow() {
    var btn = document.getElementById('btn-gtasks-sync-now');
    if (btn) btn.disabled = true;
    return u().request('/tarefas/google/sync', { method: 'POST' })
      .then(function(res) {
        if (res.skipped) {
          var msg = 'Sync de tarefas indisponível';
          if (res.reason === 'not_connected') msg = 'Conecte o Google primeiro';
          else if (res.reason === 'missing_scope') msg = 'Reconecte o Google para incluir Tasks';
          else if (res.reason === 'disabled') msg = 'Sync de tarefas desativado';
          u().showToast(msg, true);
          return;
        }
        if (res.error) {
          u().showToast('Erro: ' + res.error, true);
          return;
        }
        var s = res.stats || {};
        u().showToast('Tasks: +' + (s.imported || 0) + ' importadas, ' + (s.exported || 0) + ' enviadas');
        loadConnectSettings();
        if (window.TarefasApp) window.TarefasApp.refresh(false);
      })
      .catch(function(err) { u().showToast(err.message, true); })
      .then(function() { if (btn) btn.disabled = false; });
  }

  function syncCalendarNow() {
    var btn = document.getElementById('btn-gcal-sync-now');
    if (btn) btn.disabled = true;
    return u().request('/agendamentos/google/sync', { method: 'POST' })
      .then(function(res) {
        if (res.skipped) {
          u().showToast(res.reason === 'not_connected' ? 'Conecte o Google primeiro' : 'Sync desativado', true);
          return;
        }
        if (res.error) {
          u().showToast('Erro: ' + res.error, true);
          return;
        }
        var s = res.stats || {};
        u().showToast('Sync: +' + (s.imported || 0) + ' importados, ' + (s.exported || 0) + ' enviados');
        loadConnectSettings();
        if (window.CalendarApp) window.CalendarApp.refresh(false);
      })
      .catch(function(err) { u().showToast(err.message, true); })
      .then(function() { if (btn) btn.disabled = false; });
  }

  function sendGmailTest() {
    var btn = document.getElementById('btn-gmail-test');
    if (btn) btn.disabled = true;
    return u().request('/settings/google-gmail/test', { method: 'POST' })
      .then(function() {
        u().showToast('E-mail de teste enviado — verifique sua caixa de entrada');
      })
      .catch(function(err) { u().showToast(err.message, true); })
      .then(function() { if (btn) btn.disabled = false; });
  }

  function sendDigestNow() {
    var btn = document.getElementById('btn-gmail-digest-now');
    if (btn) btn.disabled = true;
    return u().request('/settings/google-gmail/digest-now', { method: 'POST' })
      .then(function() {
        u().showToast('Resumo semanal enviado');
        loadConnectSettings();
      })
      .catch(function(err) { u().showToast(err.message, true); })
      .then(function() { if (btn) btn.disabled = false; });
  }

  function saveGmailSettings(partial) {
    return saveSettings({ googleGmail: partial }).then(function() {
      loadConnectSettings();
    });
  }

  function setBackupBusy(busy) {
    var btn = document.getElementById('btn-backup-now');
    var hint = document.getElementById('backup-progress-hint');
    if (!btn) return;
    btn.disabled = !!busy;
    btn.classList.toggle('is-busy', !!busy);
    if (hint) hint.classList.toggle('hidden', !busy);
    if (busy) {
      btn.innerHTML = '<span class="btn-spinner" aria-hidden="true"></span> Criando backup…';
    } else {
      btn.innerHTML = '<span class="btn-icon-left" data-icon="save" data-icon-size="16"></span> Criar backup agora';
      if (u().applyIcons) u().applyIcons();
    }
  }

  function createBackupNow() {
    var btn = document.getElementById('btn-backup-now');
    if (!btn || btn.disabled) return;
    setBackupBusy(true);
    u().showToast('Criando backup… aguarde (ZIP de ~1 GB + Drive pode levar alguns minutos).', false, 600000);
    return u().request('/backups/create', { method: 'POST' })
      .then(function(res) {
        var msg = 'Backup criado: ' + res.filename;
        var hasError = false;
        if (res.uploads && res.uploads.zipFilename && !res.uploads.skipped) {
          msg += ' + ' + res.uploads.zipFilename;
        } else if (res.uploads && res.uploads.reason === 'empty') {
          msg += ' (uploads vazio)';
        } else if (res.uploads && res.uploads.error) {
          msg += ' (uploads: ' + res.uploads.error + ')';
          hasError = true;
        }
        if (res.drive && !res.drive.skipped && !res.drive.error) {
          msg += ' — enviado ao Google Drive';
        } else if (res.drive && res.drive.error) {
          msg += ' (Drive: ' + res.drive.error + ')';
          hasError = true;
        }
        if (res.uploads && res.uploads.drive && res.uploads.drive.error) {
          msg += ' (ZIP Drive: ' + res.uploads.drive.error + ')';
          hasError = true;
        }
        u().showToast(msg, hasError, 12000);
        return loadBackups().then(function() { return loadBackupSettings(); });
      })
      .catch(function(err) {
        u().showToast(err.message || 'Falha ao criar backup', true, 12000);
      })
      .then(function() { setBackupBusy(false); });
  }

  function handleDeepLink() {
    var params = new URLSearchParams(window.location.search);
    if (params.get('page') !== 'configuracoes') return;

    var tab = params.get('tab') || 'backup';
    document.querySelectorAll('.nav-btn').forEach(function(b) { b.classList.remove('active'); });
    document.querySelectorAll('.page').forEach(function(p) { p.classList.remove('active'); });
    var navBtn = document.querySelector('.nav-btn[data-page="configuracoes"]');
    if (navBtn) navBtn.classList.add('active');
    document.getElementById('page-configuracoes').classList.add('active');
    setTab(tab);

    if (params.get('drive') === 'ok') u().showToast('Conta Google conectada!');
    if (params.get('drive') === 'error') {
      u().showToast('Google: ' + decodeURIComponent(params.get('msg') || 'Falha ao conectar'), true);
    }
    if (params.get('whatsapp') === 'ok') u().showToast('WhatsApp configurado!');

    if (window.history && window.history.replaceState) {
      window.history.replaceState({}, '', window.location.pathname);
    }

    refresh();
  }

  function refresh() {
    loadBackups();
    loadConnectSettings();
    loadBackupSettings();
    if (activeTab === 'agendamento') loadAgendamentoSettings();
  }

  function initSettings() {
    document.querySelectorAll('.settings-tab').forEach(function(tab) {
      tab.addEventListener('click', function() {
        setTab(tab.getAttribute('data-tab'));
      });
    });

    document.getElementById('btn-backup-now').addEventListener('click', createBackupNow);
    var includeUploadsEl = document.getElementById('backup-include-uploads');
    if (includeUploadsEl) {
      includeUploadsEl.addEventListener('change', function() {
        saveSettings({ googleDrive: { includeUploadsOnBackup: this.checked } });
      });
    }
    document.getElementById('btn-gdrive-connect').addEventListener('click', connectDrive);
    var reconnectBtn = document.getElementById('btn-gdrive-reconnect');
    if (reconnectBtn) reconnectBtn.addEventListener('click', connectDrive);
    document.getElementById('btn-gdrive-disconnect').addEventListener('click', disconnectDrive);
    document.getElementById('btn-gcal-sync-now').addEventListener('click', syncCalendarNow);
    document.getElementById('btn-gtasks-sync-now').addEventListener('click', syncTasksNow);

    document.getElementById('gcal-sync-enabled').addEventListener('change', function() {
      saveSettings({ googleCalendar: { syncEnabled: this.checked } });
      loadConnectSettings();
    });
    document.getElementById('gcal-sync-on-open').addEventListener('change', function() {
      saveSettings({ googleCalendar: { syncOnOpen: this.checked } });
    });
    document.getElementById('gtasks-sync-enabled').addEventListener('change', function() {
      saveSettings({ googleTasks: { syncEnabled: this.checked } });
      loadConnectSettings();
    });
    document.getElementById('gtasks-sync-on-open').addEventListener('change', function() {
      saveSettings({ googleTasks: { syncOnOpen: this.checked } });
    });
    document.getElementById('gdrive-upload-on-backup').addEventListener('change', function() {
      saveSettings({ googleDrive: { uploadOnBackup: this.checked } });
      loadConnectSettings();
    });

    var gmailEnabled = document.getElementById('gmail-enabled');
    if (gmailEnabled) {
      gmailEnabled.addEventListener('change', function() {
        saveGmailSettings({ enabled: this.checked });
      });
      document.getElementById('gmail-notify-backup').addEventListener('change', function() {
        saveGmailSettings({ notifyBackup: this.checked });
      });
      document.getElementById('gmail-weekly-digest').addEventListener('change', function() {
        saveGmailSettings({ weeklyDigest: this.checked });
      });
      document.getElementById('gmail-digest-day').addEventListener('change', function() {
        saveGmailSettings({ digestDay: parseInt(this.value, 10) });
      });
      document.getElementById('gmail-digest-hour').addEventListener('change', function() {
        saveGmailSettings({ digestHour: parseInt(this.value, 10) });
      });
      document.getElementById('btn-gmail-test').addEventListener('click', sendGmailTest);
      document.getElementById('btn-gmail-digest-now').addEventListener('click', sendDigestNow);
    }

    document.querySelectorAll('[data-alert-app]').forEach(function(input) {
      input.addEventListener('change', saveAgendamentoAppAlerts);
    });
    document.querySelectorAll('[data-alert-email]').forEach(function(input) {
      input.addEventListener('change', saveAgendamentoEmailAlerts);
    });
    document.querySelectorAll('[data-alert-whatsapp]').forEach(function(input) {
      input.addEventListener('change', saveAgendamentoWhatsappAlerts);
    });
    var agendaEmailEnabled = document.getElementById('agenda-email-enabled');
    if (agendaEmailEnabled) {
      agendaEmailEnabled.addEventListener('change', function() {
        saveGmailSettings({ notifyAgendamentos: this.checked });
      });
    }
    var agendaWhatsappEnabled = document.getElementById('agenda-whatsapp-enabled');
    if (agendaWhatsappEnabled) {
      agendaWhatsappEnabled.addEventListener('change', function() {
        saveWhatsappSettings({ notifyAgendamentos: this.checked }).then(function() {
          loadAgendamentoSettings();
        });
      });
    }

    var waPhone = document.getElementById('whatsapp-phone');
    var waKey = document.getElementById('whatsapp-apikey');
    var waTmKey = document.getElementById('whatsapp-textmebot-key');
    if (waPhone) waPhone.addEventListener('blur', saveWhatsappCredentials);
    if (waKey) waKey.addEventListener('blur', saveWhatsappCredentials);
    if (waTmKey) waTmKey.addEventListener('blur', saveWhatsappCredentials);

    var waEnabled = document.getElementById('whatsapp-enabled');
    if (waEnabled) {
      waEnabled.addEventListener('change', function() {
        saveWhatsappSettings({ enabled: this.checked });
      });
      document.getElementById('whatsapp-notify-backup').addEventListener('change', function() {
        saveWhatsappSettings({ notifyBackup: this.checked });
      });
      document.getElementById('whatsapp-weekly-digest').addEventListener('change', function() {
        saveWhatsappSettings({ weeklyDigest: this.checked });
      });
      document.getElementById('whatsapp-digest-day').addEventListener('change', function() {
        saveWhatsappSettings({ digestDay: parseInt(this.value, 10) });
      });
      document.getElementById('whatsapp-digest-hour').addEventListener('change', function() {
        saveWhatsappSettings({ digestHour: parseInt(this.value, 10) });
      });
      var waDelay = document.getElementById('whatsapp-delivery-delay');
      if (waDelay) {
        waDelay.addEventListener('change', function() {
          saveWhatsappSettings({ deliveryDelayMinutes: parseInt(this.value, 10) });
        });
      }
      document.getElementById('btn-whatsapp-test').addEventListener('click', sendWhatsappTest);
      document.getElementById('btn-whatsapp-digest-now').addEventListener('click', sendWhatsappDigestNow);
    }

    var chipsEl = document.getElementById('google-integration-chips');
    if (chipsEl) {
      chipsEl.addEventListener('click', function(e) {
        var btn = e.target.closest('[data-google-integration]');
        if (!btn || !window.GoogleIntegrationHelp) return;
        var id = btn.getAttribute('data-google-integration');
        var integration = (lastGoogleStatus && lastGoogleStatus.integrations || []).find(function(i) {
          return i.id === id;
        });
        window.GoogleIntegrationHelp.open(id, integration, lastGoogleStatus);
      });
    }

    handleDeepLink();
  }

  window.SettingsApp = {
    init: initSettings,
    refresh: refresh,
    setTab: setTab,
    handleDeepLink: handleDeepLink,
    syncCalendarNow: syncCalendarNow,
    syncTasksNow: syncTasksNow
  };
})();
