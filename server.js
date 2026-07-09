const express = require('express');
const cors = require('cors');
const path = require('path');
const { connectDatabase } = require('./config/database');
const backupService = require('./services/backup');
const emailNotifications = require('./services/emailNotifications');

const categoryRoutes = require('./routes/categories');
const commandRoutes = require('./routes/commands');
const accessRoutes = require('./routes/accesses');
const backupRoutes = require('./routes/backups');
const agendamentoRoutes = require('./routes/agendamentos');
const tutorialRoutes = require('./routes/tutorials');
const passoRoutes = require('./routes/passos');
const guiaCategoriaRoutes = require('./routes/guia-categorias');
const authRoutes = require('./routes/auth');
const authService = require('./services/auth');
const tarefaRoutes = require('./routes/tarefas');
const tarefaTipoRoutes = require('./routes/tarefa-tipos');
const dashboardRoutes = require('./routes/dashboard');
const baseDownloadRoutes = require('./routes/base-download');
const homologacaoBaseRoutes = require('./routes/homologacao-base');
const settingsRoutes = require('./routes/settings');
const exportRoutes = require('./routes/export');
const diagramaRoutes = require('./routes/diagramas');
const contasRoutes = require('./routes/contas');
const publicacoesRoutes = require('./routes/publicacoes');
const customizacoesRoutes = require('./routes/customizacoes');
const { UPLOADS_DIR } = require('./config/upload');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(UPLOADS_DIR));

app.use('/api/categories', categoryRoutes);
app.use('/api/commands', commandRoutes);
app.use('/api/accesses', accessRoutes);
app.use('/api/backups', backupRoutes);
app.use('/api/agendamentos', agendamentoRoutes);
app.use('/api/tutorials', tutorialRoutes);
app.use('/api/passos', passoRoutes);
app.use('/api/guia-categorias', guiaCategoriaRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/tarefas', tarefaRoutes);
app.use('/api/tarefa-tipos', tarefaTipoRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/base-download', baseDownloadRoutes);
app.use('/api/homologacao-base', homologacaoBaseRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/export', exportRoutes);
app.use('/api/diagramas', diagramaRoutes);
app.use('/api/contas', contasRoutes);
app.use('/api/publicacoes', publicacoesRoutes);
app.use('/api/customizacoes', customizacoesRoutes);
app.use('/api/customizacao', require('./routes/customizacao'));

app.get('/api/health', function(req, res) {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/api', function(req, res) {
  res.status(404).json({ error: 'Rota da API não encontrada: ' + req.method + ' ' + req.originalUrl });
});

app.get('*', function(req, res) {
  if (req.path === '/login.html' || req.path === '/login') {
    return res.sendFile(path.join(__dirname, 'public', 'login.html'));
  }
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

function scheduleBackup() {
  var lastBackupDay = null;

  setInterval(async function() {
    var now = new Date();
    var dayKey = now.getFullYear() + '-' + now.getMonth() + '-' + now.getDate();

    if (now.getHours() === 2 && now.getMinutes() === 0 && lastBackupDay !== dayKey) {
      lastBackupDay = dayKey;
      try {
        var result = await backupService.createBackup();
        console.log('[Backup] Automático criado:', result.filename);
      } catch (err) {
        console.error('[Backup] Erro no backup automático:', err.message);
        emailNotifications.notifyBackupFailure(err.message).catch(function() {});
      }
    }
  }, 60000);

  console.log('[Backup] Agendado para todo dia às 02:00');
}

function scheduleEmailNotifications() {
  setInterval(function() {
    emailNotifications.runScheduledChecks().catch(function(err) {
      console.warn('[Google Gmail]', err.message);
    });
  }, 60000);

  console.log('[Google Gmail] Lembretes e resumo semanal agendados (verificação a cada 1 min)');
  console.log('[WhatsApp] Lembretes, resumo semanal e contas (dia 20) agendados (verificação a cada 1 min)');
}

connectDatabase()
  .then(async function() {
    console.log('MongoDB conectado');

    await authService.ensureDefaultUser();
    console.log('Usuário padrão verificado');

    scheduleBackup();
    scheduleEmailNotifications();

    app.locals.port = PORT;

    app.listen(PORT, function() {
      console.log('Servidor rodando em http://localhost:' + PORT);
    });

    if (backupService.shouldCreateStartupBackup()) {
      backupService.createBackup()
        .then(function(initial) {
          console.log('[Backup] Inicial criado:', initial.filename);
        })
        .catch(function(err) {
          console.warn('[Backup] Não foi possível criar backup inicial:', err.message);
          emailNotifications.notifyBackupFailure(err.message).catch(function() {});
        });
    } else {
      console.log('[Backup] Backup recente encontrado — pulando criação na inicialização');
    }
  })
  .catch(function(err) {
    console.error('Erro ao conectar MongoDB:', err.message);
    process.exit(1);
  });
