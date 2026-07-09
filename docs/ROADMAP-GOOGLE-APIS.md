# Roadmap — Integrações Google (Meus Comandos)

Plano de implementação em fases para expandir o ecossistema Google além do **Drive** (backup) e **Calendar** (agenda), já existentes.

**Stack atual:** Node 14 · Express · MongoDB · OAuth em `config/google-oauth.js` · tokens em `config/google-drive-tokens.json`

**Padrão a seguir em todas as fases:**
- Serviço dedicado em `services/google*.js`
- Escopos adicionados em `services/googleAuth.js`
- Rotas em `routes/` + toggles em **Configurações → Conectar**
- Reconexão OAuth quando novos escopos forem necessários
- Uso local (`localhost:3000`) — sem publicar app na Google

---

## Visão geral das fases

| Fase | Integração | Prioridade | Depende de |
|------|------------|------------|------------|
| 0 | Fundação OAuth (escopos, UI, erros) | — | Drive + Calendar ✅ |
| 1 | Google Tasks | Alta | Fase 0 |
| 2 | Gmail | Alta | Fase 0 |
| 3 | Google Sheets | Alta | Fase 0 |
| 4 | Google Docs | Média | Fase 0 |
| 5 | Google Drive (uploads/) | Média | Drive ✅ |

---

## Fase 0 — Fundação (pré-requisito)

**Objetivo:** Preparar o código para múltiplas APIs sem duplicar lógica OAuth.

### Tarefas

- [ ] Centralizar lista de escopos em `config/google-scopes.js` (ou constante única em `googleAuth.js`)
- [ ] Expor em `GET /api/settings/google/status` quais escopos estão concedidos vs. pendentes
- [ ] Na UI Conectar: indicar integrações ativas (Drive · Agenda · Tasks · …)
- [ ] Botão único **Reconectar** quando faltar escopo de uma fase nova
- [ ] Log padronizado `[Google <serviço>]` para debug local
- [ ] Documentar no Cloud Console: ativar APIs antes de cada fase

### Escopos já em uso

```
https://www.googleapis.com/auth/drive.file
https://www.googleapis.com/auth/calendar.events
```

### Critério de pronto

- Adicionar um escopo novo exige alterar **um arquivo** + reconectar conta
- Status na tela mostra claramente o que está conectado

---

## Fase 1 — Google Tasks API

**Prioridade:** Alta  
**Benefício:** Sincronizar **Minhas Tarefas** com Google Tasks (celular, widget, Assistente Google).

### Cloud Console

- [ ] Ativar **Google Tasks API**
- [ ] Adicionar escopo: `https://www.googleapis.com/auth/tasks`

### Backend

| Item | Descrição |
|------|-----------|
| `services/googleTasks.js` | Listar, criar, atualizar, concluir, excluir tasks |
| `models/Tarefa.js` | Campos: `googleTaskId`, `googleTaskListId`, `googleUpdated`, `origem` (`local` \| `google`) |
| `routes/tarefas.js` | `POST /google/sync`, hooks CRUD → push assíncrono |
| `settingsStore` | `googleTasks: { syncEnabled, syncOnOpen, taskListId, lastSyncAt }` |

### Lógica de sync (espelhar Calendar)

1. **Importar:** tasks do Google → criar/atualizar `Tarefa` local (ignorar as criadas por nós via `extendedProperties` ou nota `[Meus Comandos]`)
2. **Exportar:** tarefas locais sem `googleTaskId` → criar no Google
3. **Concluir:** marcar aqui ou no celular reflete nos dois lados (`completed` ↔ `concluida`)
4. **Listas:** usar lista padrão `Meus Comandos` ou `@default`

### UI

- [ ] Configurações → Conectar: checkbox **Sincronizar tarefas** + **Sync agora**
- [ ] Tela Minhas Tarefas: botão **Sync Google** + badge **G** (igual agenda)
- [ ] Sync automático ao abrir tarefas (toggle)

### Critérios de aceite

- [ ] Criar tarefa no app → aparece no Google Tasks em até 1 sync
- [ ] Concluir no celular → reflete no app após sync/abrir tela
- [ ] Excluir em um lado remove no outro (ou marca órfã — definir política)
- [ ] Tipos/cores locais (`TarefaTipo`) permanecem só no app (Google não tem tipo)

### Estimativa de esforço

~2–3 dias (reutiliza padrão `googleCalendar.js`)

---

## Fase 2 — Gmail API

**Prioridade:** Alta  
**Benefício:** Lembretes por e-mail, avisos de backup e resumo semanal.

### Cloud Console

- [ ] Ativar **Gmail API**
- [ ] Escopo: `https://www.googleapis.com/auth/gmail.send` (apenas enviar — mínimo necessário)

### Backend

| Item | Descrição |
|------|-----------|
| `services/googleGmail.js` | `sendEmail({ to, subject, html, text })` via `users.messages.send` |
| `services/emailNotifications.js` | Orquestra *quando* enviar (agendamento, backup, dashboard) |
| `settingsStore` | `googleGmail: { enabled, notifyAgendamentos, notifyBackup, weeklyDigest, digestDay, digestHour }` |
| `server.js` / cron | Job diário: lembretes 15 min antes + resumo semanal (domingo 8h?) |

### Casos de uso

| Evento | E-mail |
|--------|--------|
| Agendamento em 15 min | Assunto: `Lembrete: {titulo}` + hora + descrição |
| Backup OK no Drive | `Backup salvo: {filename}` |
| Backup falhou | Erro + link para Configurações |
| Resumo semanal | Total tarefas, concluídas, próximos agendamentos, link localhost |

### UI

- [ ] Configurações → nova subseção **Notificações por e-mail**
- [ ] Toggles: lembretes de agenda · backup · resumo semanal
- [ ] Destinatário = e-mail da conta Google conectada (sem campo extra)

### Critérios de aceite

- [ ] Lembrete de agendamento chega no Gmail (além do banner na tela)
- [ ] Backup manual/automático dispara e-mail de sucesso ou falha
- [ ] Resumo semanal 1x por semana quando habilitado
- [ ] Não envia spam: no máximo 1 lembrete por evento

### Estimativa de esforço

~2 dias

---

## Fase 3 — Google Sheets API

**Prioridade:** Alta  
**Benefício:** Exportar dados e relatórios para compartilhar com o time.

### Cloud Console

- [ ] Ativar **Google Sheets API** (+ **Google Drive API** já ativa — arquivos ficam no Drive)
- [ ] Escopo: `https://www.googleapis.com/auth/spreadsheets` ou `drive.file` se criar só arquivos do app

### Backend

| Item | Descrição |
|------|-----------|
| `services/googleSheets.js` | Criar planilha, preencher abas, formatar cabeçalho |
| `routes/export.js` ou rotas por módulo | `POST /api/export/sheets/comandos`, `.../acessos`, `.../tarefas`, `.../dashboard` |

### Exportações planejadas

| Aba / Arquivo | Conteúdo |
|---------------|----------|
| **Comandos** | título, comando, categoria, sistema |
| **Acessos** | título, URL, usuário (senha **não** exportar ou mascarar) |
| **Tarefas** | título, tipo, data, status |
| **Dashboard mensal** | KPIs do mês + gráfico como tabela |

### UI

- [ ] Botões **Exportar para Sheets** em: Listagem, Acessos, Tarefas, Dashboard
- [ ] Toast com link **Abrir planilha** (`spreadsheetUrl`)
- [ ] Opcional: pasta Drive `Meus Comandos Export` (como backups)

### Segurança

- **Nunca** exportar senhas em texto claro — coluna senha omitida ou `********`
- Aviso antes de exportar acessos

### Critérios de aceite

- [ ] Cada export gera planilha nova com data no nome (`comandos-2026-06-17`)
- [ ] Dashboard mensal bate com números da tela
- [ ] Link abre planilha no navegador logado na mesma conta Google

### Estimativa de esforço

~2–3 dias

---

## Fase 4 — Google Docs API

**Prioridade:** Média  
**Benefício:** Passo a passo e runbooks compartilháveis como documento formatado.

### Cloud Console

- [ ] Ativar **Google Docs API**
- [ ] Escopo: `https://www.googleapis.com/auth/documents` (+ `drive.file` para salvar)

### Backend

| Item | Descrição |
|------|-----------|
| `services/googleDocs.js` | Criar doc vazio → `batchUpdate` com conteúdo estruturado |
| `routes/passos.js` | `POST /:id/export/google-doc` |
| `routes/commands.js` | `POST /export/runbook?categoria=` — runbook por categoria |

### Formato Passo a Passo

- Título H1
- Cada passo: numeração, texto, links clicáveis, blocos código em monospace
- Rodapé: gerado em `Meus Comandos` + data

### Formato Runbook (comandos)

- Uma seção por categoria
- Cada comando: título + bloco `comando` copiável + sistema

### UI

- [ ] Passo a Passo: botão **Exportar para Google Docs**
- [ ] Listagem: **Gerar runbook** (categoria atual ou todas)

### Critérios de aceite

- [ ] Tutorial exportado legível no Google Docs (links e quebras de linha OK)
- [ ] Runbook agrupa comandos por categoria corretamente
- [ ] Documento criado na conta conectada, link retornado na UI

### Estimativa de esforço

~2–3 dias

---

## Fase 5 — Google Drive — pasta `uploads/`

**Prioridade:** Média  
**Benefício:** Backup/restauração completa incluindo PDFs e arquivos de tutorial.

### Cloud Console

- Escopo atual `drive.file` **limita** a arquivos criados pelo app — suficiente se o app sempre fizer upload
- Se precisar ler pasta existente ampla: avaliar `drive.appdata` ou upload sempre via app

### Backend

| Item | Descrição |
|------|-----------|
| `services/googleDrive.js` | Expandir: `syncUploadsFolder()`, `restoreUploadsFromDrive()` |
| `services/backup.js` | Após backup JSON, zipar `uploads/` ou enviar arquivos um a um |
| Rotina restore | Baixar arquivos de `Meus Comandos Uploads/` → `uploads/` local |

### Estratégia de arquivos

**Opção A (recomendada):** ZIP `uploads/` → `uploads-backup.zip` na pasta `Meus Comandos Backups`  
**Opção B:** Mirror arquivo a arquivo em subpasta `Meus Comandos Uploads`

### UI

- [ ] Configurações → Backup: checkbox **Incluir uploads no Drive**
- [ ] Restaurar: opção **Baixar uploads do Drive** (junto com restore JSON)
- [ ] Indicador de tamanho total em `uploads/`

### Critérios de aceite

- [ ] Backup com uploads restaura tutoriais/PDFs após formatar PC
- [ ] Mantém limite de 3 backups (JSON + zip contam como par ou zip dentro do fluxo)
- [ ] Falha em um arquivo não aborta o backup inteiro (log + continua)

### Estimativa de esforço

~2 dias

---

## Ordem recomendada de execução

```
Fase 0 (fundação)
    ↓
Fase 1 — Tasks          ← maior valor diário, mesmo padrão da Agenda
    ↓
Fase 2 — Gmail          ← lembretes independentes, rápido de validar
    ↓
Fase 3 — Sheets         ← export pontual, baixo risco
    ↓
Fase 5 — Drive uploads  ← completa o backup existente
    ↓
Fase 4 — Docs           ← polish / compartilhamento
```

---

## Checklist Google Cloud (uma vez por API)

Para cada fase nova:

1. [Google Cloud Console](https://console.cloud.google.com/) → projeto **Meus Comandos**
2. **Biblioteca** → ativar API
3. Tela de consentimento OAuth → escopos adicionais aparecem no reconnect
4. **Meus Comandos** → Configurações → **Reconectar conta Google**
5. Testar em `localhost:3000`

---

## Arquivos do projeto (referência)

| Área | Caminhos atuais |
|------|-----------------|
| OAuth | `config/google-oauth.js`, `services/googleAuth.js` |
| Drive backup | `services/googleDrive.js` |
| Calendar sync | `services/googleCalendar.js` |
| Settings UI | `public/js/settings.js`, `public/index.html` (#page-configuracoes) |
| Tokens | `config/google-drive-tokens.json` (gitignored) |

---

## Riscos e decisões

| Tema | Decisão sugerida |
|------|------------------|
| Conflito de sync | Última alteração vence; usar `updated` do Google vs `updatedAt` local |
| Credenciais no código | OK para uso local; não commitar em repo público |
| Limite de quota Gmail | Uso pessoal — muito abaixo dos limites diários |
| Senhas em Sheets | Nunca exportar; aviso explícito na UI |
| Tamanho `uploads/` | ZIP + aviso se > 100 MB |

---

## Próximo passo

Começar pela **Fase 0** (se ainda não estiver 100%) e em seguida **Fase 1 — Google Tasks**, reaproveitando o modelo de `googleCalendar.js` e os campos `googleEventId` / `origem` já usados em agendamentos.

---

*Documento criado em jun/2026 — atualizar conforme cada fase for concluída.*
