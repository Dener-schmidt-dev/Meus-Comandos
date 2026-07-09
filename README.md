# Meus Comandos

<p align="center">
  <img src="docs/readme-assets/dashboard.png" alt="Dashboard do Meus Comandos" width="100%">
</p>

<p align="center">
  <strong>Central web para organizar tarefas, acessos, rotinas, publicacoes, tutoriais, diagramas e integracoes do dia a dia dev.</strong>
</p>

<p align="center">
  <a href="#visao-geral">Visao geral</a> |
  <a href="#modulos">Modulos</a> |
  <a href="#galeria">Galeria</a> |
  <a href="#como-rodar">Como rodar</a> |
  <a href="#configuracao">Configuracao</a> |
  <a href="#estrutura">Estrutura</a>
</p>

<p align="center">
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-14.17.3-3c873a?style=for-the-badge&logo=node.js&logoColor=white">
  <img alt="Express" src="https://img.shields.io/badge/Express-API-111827?style=for-the-badge&logo=express&logoColor=white">
  <img alt="MongoDB" src="https://img.shields.io/badge/MongoDB-Database-13aa52?style=for-the-badge&logo=mongodb&logoColor=white">
  <img alt="Status" src="https://img.shields.io/badge/status-em%20desenvolvimento-4f8cff?style=for-the-badge">
</p>

## Visao Geral

O **Meus Comandos** e um sistema web local feito para centralizar a rotina de desenvolvimento e suporte em uma unica interface. A ideia e reduzir contexto espalhado: tarefas ficam no Kanban, credenciais ficam catalogadas, rotinas aparecem no calendario, publicacoes ganham historico, e materiais como tutoriais, diagramas e documentos ficam a poucos cliques.

O projeto combina um backend em **Node.js + Express**, persistencia com **MongoDB/Mongoose**, telas web em HTML/CSS/JavaScript e servicos auxiliares para Google APIs, exportacoes, backups, uploads e automacoes.

### Destaques

- Dashboard com indicadores, graficos e exportacao para Google Sheets.
- Kanban de tarefas com status, filtros, busca, prioridade e datas.
- Agenda mensal/semanal/diaria para rotinas, reunioes e lembretes recorrentes.
- Cofre visual de acessos e senhas com filtros por tipo, ambiente e favoritos.
- Area de tutoriais e passo a passo para documentar conhecimento do time.
- Criacao e consulta de diagramas e fluxogramas visuais.
- Controle de publicacoes com historico, APIs vinculadas e analises.
- Integracoes com Google Drive, Docs, Sheets, Calendar, Gmail e Tasks.
- Backup, exportacoes, upload de imagens/videos e geracao de documentos.

## Modulos

| Modulo | O que resolve |
| --- | --- |
| **Dashboard** | Consolida produtividade, conclusoes, pendencias e rendimento mensal. |
| **Minhas Tarefas** | Organiza demandas em Kanban ou lista, com filtros por andamento. |
| **Agendamentos** | Centraliza rotinas, publicacoes, reunioes e recorrencias. |
| **Acessos e Senhas** | Mantem acessos internos catalogados com copia rapida e favoritos. |
| **Passo a Passo** | Guarda tutoriais em video, guias e categorias para consulta do time. |
| **Diagramas & Fluxogramas** | Cria mapas de processo e fluxos visuais interativos. |
| **Controle de Publicacoes** | Registra publicacoes de APIs, tarefas vinculadas e analises por periodo. |

## Galeria

> Clique em uma imagem para abrir em tamanho maior no GitHub.

### Dashboard

Visao executiva com totais, concluidas, pendentes, distribuicao por tipo de tarefa e rendimento mensal.

<a href="docs/readme-assets/dashboard.png">
  <img src="docs/readme-assets/dashboard.png" alt="Tela de dashboard" width="100%">
</a>

### Minhas Tarefas

Quadro Kanban com colunas de fluxo, busca, contadores por status, datas, prioridade e alternancia para lista.

<a href="docs/readme-assets/tarefas.png">
  <img src="docs/readme-assets/tarefas.png" alt="Tela de tarefas em Kanban" width="100%">
</a>

### Agendamentos

Calendario de rotinas com navegacao por mes, semana e dia, alem de proximos eventos e classificacao por tipo.

<a href="docs/readme-assets/agendamentos.png">
  <img src="docs/readme-assets/agendamentos.png" alt="Tela de agendamentos" width="100%">
</a>

### Acessos e Senhas

Catalogo visual de credenciais com busca, filtros, favoritos, ambientes, tipos de acesso e acoes rapidas.

<a href="docs/readme-assets/acessos.png">
  <img src="docs/readme-assets/acessos.png" alt="Tela de acessos e senhas" width="100%">
</a>

### Passo a Passo

Biblioteca de tutoriais, guias, categorias e etapas para transformar conhecimento recorrente em processo consultavel.

<a href="docs/readme-assets/passo-a-passo.png">
  <img src="docs/readme-assets/passo-a-passo.png" alt="Tela de passo a passo" width="100%">
</a>

### Diagramas & Fluxogramas

Area para criar, duplicar, editar e organizar fluxos visuais de processos e sistemas.

<a href="docs/readme-assets/diagramas.png">
  <img src="docs/readme-assets/diagramas.png" alt="Tela de diagramas e fluxogramas" width="100%">
</a>

### Controle de Publicacoes

Historico de publicacoes, APIs envolvidas, responsavel, periodo de analise e graficos de volume.

<a href="docs/readme-assets/publicacoes.png">
  <img src="docs/readme-assets/publicacoes.png" alt="Tela de controle de publicacoes" width="100%">
</a>

## Como Rodar

### Requisitos

- Node.js **14.17.3** ou compativel.
- MongoDB em execucao local ou remoto.
- Git instalado.

### Instalacao

```bash
git clone https://github.com/Dener-schmidt-dev/meus-comandos.git
cd meus-comandos
npm install
npm start
```

Depois acesse:

```text
http://localhost:3000
```

> A porta pode variar conforme a configuracao do `server.js` ou variaveis de ambiente.

## Configuracao

O projeto usa arquivos locais de configuracao e algumas variaveis de ambiente para dados sensiveis. Arquivos reais com tokens e segredos ficam fora do Git via `.gitignore`.

### Google OAuth

Para usar as integracoes Google, configure as variaveis:

```bash
GOOGLE_CLIENT_ID=seu-client-id
GOOGLE_CLIENT_SECRET=seu-client-secret
```

Tambem existe um exemplo versionado em:

```text
config/settings.example.json
```

### Arquivos Ignorados

O repositorio nao publica:

- `node_modules/`
- `uploads/`
- `backups/`
- `logs/`
- arquivos locais de settings e tokens em `config/`
- artefatos temporarios de documentos

## Estrutura

```text
meus-comandos/
|-- config/       # Configuracoes, OAuth, upload e banco
|-- docs/         # Documentacao e assets do README
|-- documentos/   # Templates e documentos do sistema
|-- models/       # Schemas Mongoose
|-- public/       # Frontend: HTML, CSS, JS e assets
|-- routes/       # Rotas HTTP da aplicacao
|-- scripts/      # Scripts auxiliares para Windows
|-- services/     # Regras de negocio e integracoes
|-- server.js     # Entrada principal do servidor
`-- package.json  # Dependencias e scripts
```

## Integracoes

O sistema possui servicos preparados para trabalhar com:

- Google Drive
- Google Docs
- Google Sheets
- Google Calendar
- Google Gmail
- Google Tasks
- Exportacao ICS
- Backups e compactacao de uploads
- Geracao de documentos `.docx`
- Exportacoes e relatorios

<details>
<summary><strong>Scripts disponiveis</strong></summary>

```bash
npm start
npm run dev
```

Ambos iniciam o servidor Node.

</details>

<details>
<summary><strong>Notas de seguranca</strong></summary>

- Nao publique credenciais reais no repositorio.
- Use variaveis de ambiente para `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`.
- Revogue e gere novos segredos caso algum token tenha sido exposto.
- Mantenha `uploads/`, `backups/`, `logs/` e settings locais fora do Git.

</details>

## Roadmap

Algumas ideias naturais para evoluir o projeto:

- Autenticacao com perfis de acesso.
- Deploy em ambiente privado.
- Testes automatizados para rotas e servicos principais.
- Documentacao de instalacao com MongoDB local e remoto.
- Pipeline de backup versionado fora do repositorio.

## Licenca

Projeto pessoal em desenvolvimento.
