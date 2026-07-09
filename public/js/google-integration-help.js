(function() {
  'use strict';

  var INTEGRATIONS = {
    drive: {
      title: 'Google Drive',
      intro: 'O Drive guarda backups e arquivos gerados pelo app. Tudo fica na sua conta Google, em pastas criadas automaticamente pelo Meus Comandos.',
      sections: [
        {
          heading: 'Backup de dados',
          items: [
            'Envio automático do backup JSON todo dia às 02:00 (se ativado em Configurações → Conectar).',
            'Backup manual na aba Backup — botão "Criar backup agora".',
            'Opcional: incluir a pasta uploads/ compactada em ZIP (tutoriais, PDFs e imagens).',
            'Mantém até 3 pares de backup (JSON + ZIP) na pasta Meus Comandos Backups.',
            'Restaurar backup JSON ou baixar uploads do Drive na aba Backup.'
          ]
        },
        {
          heading: 'Outras integrações que usam o Drive',
          items: [
            'Google Sheets — planilhas exportadas vão para Meus Comandos Export.',
            'Google Docs — documentos exportados vão para Meus Comandos Docs.',
            'Identificação do e-mail da conta conectada (usado pelo Gmail).'
          ]
        },
        {
          heading: 'Onde configurar',
          items: [
            'Configurações → Conectar — ativar "Backup automático no Drive".',
            'Configurações → Backup — incluir uploads, restaurar arquivos.'
          ]
        }
      ]
    },
    calendar: {
      title: 'Google Agenda',
      intro: 'Sincroniza os agendamentos do app com o Google Calendar. Alterações em um lado refletem no outro após a sincronização.',
      sections: [
        {
          heading: 'O que sincroniza',
          items: [
            'Criar, editar e excluir eventos no app → Google Agenda.',
            'Eventos criados ou alterados no celular → app (ao sincronizar).',
            'Eventos recorrentes expandidos na agenda local.',
            'Badge G nos eventos vindos do Google ou já sincronizados.'
          ]
        },
        {
          heading: 'Lembretes (não vão para o Calendar)',
          items: [
            'Alertas no app: banner, som e notificação do navegador — horários em Configurações → Agendamento.',
            'Lembretes por e-mail usam o Gmail (aba Conectar / Agendamento), não o Google Calendar.'
          ]
        },
        {
          heading: 'Onde usar',
          items: [
            'Menu Agendamentos — criar e gerenciar eventos.',
            'Configurações → Conectar — sync manual ("Sync agenda") ou automática ao abrir a tela.'
          ]
        }
      ]
    },
    tasks: {
      title: 'Google Tasks',
      intro: 'Espelha Minhas Tarefas com o Google Tasks. Útil para ver e concluir tarefas no celular, widget ou Assistente Google.',
      sections: [
        {
          heading: 'O que sincroniza',
          items: [
            'Criar, editar, concluir e excluir tarefas nos dois sentidos.',
            'Tarefas novas no app são criadas no Google Tasks.',
            'Concluir no celular reflete no app após sync.',
            'Badge G nas tarefas sincronizadas ou vindas do Google.'
          ]
        },
        {
          heading: 'O que fica só no app',
          items: [
            'Tipos e cores personalizados (TarefaTipo) — o Google Tasks não tem esse campo.',
            'Visões "Hoje" e organização local da tela Minhas Tarefas.'
          ]
        },
        {
          heading: 'Onde usar',
          items: [
            'Menu Minhas Tarefas — botão "Sync Google".',
            'Configurações → Conectar — sync ao abrir a tela ou sync manual.'
          ]
        }
      ]
    },
    gmail: {
      title: 'Gmail',
      intro: 'Envia notificações para o e-mail da conta Google conectada. O app só envia — não lê sua caixa de entrada.',
      sections: [
        {
          heading: 'Tipos de e-mail',
          items: [
            'Lembretes de agendamento — horários configuráveis em Configurações → Agendamento.',
            'Aviso quando um backup é criado (sucesso ou falha no Drive).',
            'Resumo semanal — tarefas e próximos agendamentos (dia/hora configuráveis).',
            'E-mail de teste — botão em Configurações → Conectar.'
          ]
        },
        {
          heading: 'Como funciona',
          items: [
            'Destinatário = e-mail da conta conectada (ex.: dener.empresa.2017@gmail.com).',
            'Verificação automática a cada 1 minuto para lembretes e resumo.',
            'Cada evento gera no máximo um e-mail por horário escolhido (sem spam).'
          ]
        },
        {
          heading: 'Onde configurar',
          items: [
            'Configurações → Conectar — ativar notificações, backup e resumo semanal.',
            'Configurações → Agendamento — horários dos lembretes por e-mail.'
          ]
        }
      ]
    },
    sheets: {
      title: 'Google Sheets',
      intro: 'Exporta dados do app para planilhas novas no Google Sheets, prontas para compartilhar ou analisar.',
      sections: [
        {
          heading: 'Exportações disponíveis',
          items: [
            'Comandos — título, comando, categoria e sistema (botão na listagem).',
            'Acessos — título, URL e usuário; senhas nunca são exportadas.',
            'Tarefas — título, tipo, data e status.',
            'Dashboard — KPIs e tabelas do mês selecionado.'
          ]
        },
        {
          heading: 'Detalhes',
          items: [
            'Cada export cria uma planilha nova com data no nome (ex.: comandos-2026-06-18).',
            'Arquivos salvos na pasta Meus Comandos Export no Drive.',
            'Toast com link para abrir a planilha no navegador.'
          ]
        },
        {
          heading: 'Segurança',
          items: [
            'Exportar acessos exibe aviso antes — coluna de senha omitida de propósito.'
          ]
        }
      ]
    },
    docs: {
      title: 'Google Docs',
      intro: 'Gera documentos formatados no Google Docs para compartilhar passos a passo e runbooks de comandos.',
      sections: [
        {
          heading: 'Exportações disponíveis',
          items: [
            'Passo a passo — botão "Exportar Docs" ao visualizar um mapa (título, passos, código, links).',
            'Runbook de comandos — botão "Gerar runbook" na listagem (por categoria ou todas).',
            'Cada documento inclui rodapé com data de geração.'
          ]
        },
        {
          heading: 'Formato',
          items: [
            'Títulos hierárquicos, blocos de código em fonte monoespaçada.',
            'Links clicáveis; imagens viram link para o arquivo local.',
            'Runbook agrupa comandos por categoria com sistema (VendaERP / eSaaS).'
          ]
        },
        {
          heading: 'Onde ficam',
          items: [
            'Pasta Meus Comandos Docs no Google Drive.',
            'Link aberto automaticamente após a exportação.'
          ]
        }
      ]
    }
  };

  function u() {
    return window.MCUtils;
  }

  function statusMessage(integration, status) {
    if (!status || !status.connected) {
      return { text: 'Conecte a conta Google para usar esta integração.', kind: 'off' };
    }
    if (!integration) {
      return { text: 'Integração não encontrada.', kind: 'off' };
    }
    if (integration.needsScope) {
      return { text: 'Escopo não concedido — clique em Reconectar na aba Conectar.', kind: 'warn' };
    }
    if (integration.active) {
      return { text: 'Ativo e em uso no sistema.', kind: 'on' };
    }
    if (integration.scopeOk) {
      return { text: 'Disponível — ative nas opções da aba Conectar ou use os botões nas telas.', kind: 'idle' };
    }
    return { text: 'Não disponível para esta conta.', kind: 'off' };
  }

  function renderBody(data) {
    var html = '<p class="google-help-intro">' + data.intro + '</p>';
    data.sections.forEach(function(section) {
      html += '<div class="google-help-section">' +
        '<h4>' + section.heading + '</h4>' +
        '<ul>' + section.items.map(function(item) {
          return '<li>' + item + '</li>';
        }).join('') + '</ul></div>';
    });
    return html;
  }

  function open(integrationId, integration, status) {
    var data = INTEGRATIONS[integrationId];
    if (!data || !u()) return;

    var titleEl = document.getElementById('google-help-title');
    var statusEl = document.getElementById('google-help-status');
    var bodyEl = document.getElementById('google-help-body');
    if (!titleEl || !statusEl || !bodyEl) return;

    titleEl.textContent = data.title;
    bodyEl.innerHTML = renderBody(data);

    var st = statusMessage(integration, status);
    statusEl.textContent = st.text;
    statusEl.className = 'google-help-status google-help-status-' + st.kind;

    u().openModal('modal-google-integration');
  }

  window.GoogleIntegrationHelp = {
    open: open,
    INTEGRATIONS: INTEGRATIONS
  };
})();
