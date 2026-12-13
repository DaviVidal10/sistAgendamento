# PROJECT_RULES.md — Diretrizes Oficiais do `sistAgendamento`

> **Fonte de verdade obrigatória.** Toda nova funcionalidade, refatoração, migration, correção de bug ou decisão de infraestrutura no repositório `sistAgendamento` deve seguir integralmente as regras deste documento. Em caso de conflito entre uma conveniência rápida e uma diretriz abaixo, **as regras deste documento prevalecem**.

---

## 1. Visão de Produto e Arquitetura Evolutiva (MVP → SaaS Multi-Tenant)

### 1.1 Fases do Produto
- **Fase 1 — MVP / Validação Real:**
  - Operação enxuta validada inicialmente com uma única profissional autônoma (psicóloga clínica) para consolidar o ciclo completo: liberação de horários, sessões recorrentes (semanais/quinzenais), confirmação 1-clique, controle de comparecimento, anotações privadas e fechamento financeiro mensal via WhatsApp.
  - Experiência direta e transparente na interface, sem telas administrativas desnecessárias de gestão de planos/assinaturas enquanto o foco for validação operacional.
- **Fase 2 — Escala / SaaS Multi-Tenant:**
  - Evolução para comercialização a múltiplos profissionais autônomos e clínicas independentes sobre a mesma base de código e banco de dados (isolamento lógico por tenant), com link próprio por clínica (ex.: `/clinica/[slug]`), configurações independentes e gestão segregada de pacientes, agendas, serviços e financeiro.

### 1.2 Modelagem de Dados Preparada para Multi-Tenant
- **Isolamento obrigatório por identificador de tenant:**
  - Todas as entidades principais de domínio (`usuarios` / vínculos de pacientes, `servicos`, `horarios_disponiveis`, `agendamentos`, `configuracoes_clinica` e futuras tabelas financeiras/operacionais) devem suportar isolamento por **`tenant_id`** (ou `organizacao_id` / `professional_id`, mantendo um único padrão nominal consistente em todo o schema ao iniciar a Fase 10).
  - **Regra de ouro em queries:** toda leitura, escrita, atualização e exclusão autenticada deve filtrar explicitamente pelo identificador de tenant proveniente do token JWT (`req.usuario`), **nunca** confiando em `tenant_id` enviado livremente pelo corpo/query da requisição.
  - **Índices e unicidade:** chaves únicas de domínio (como `(tenant_id, data, hora_inicio, hora_fim)` em `horarios_disponiveis` e e-mail/slug por organização) e índices compostos devem incluir o identificador do tenant para performance e isolamento real.
  - **Gestão de pacientes (arquivamento vs. exclusão):**
    - Desativar/arquivar um paciente (`ativo = false`) bloqueia login e libera apenas vagas **futuras**, preservando 100% do histórico clínico e financeiro passado.
    - Exclusão definitiva (`DELETE`) é permitida apenas quando não há histórico clínico/financeiro protegido (`concluida`, `falta`, `pagamento_status = 'pago'` ou `nota_privada` preenchida); caso contrário, retornar `409 Conflict` orientando o arquivamento.
    - Na transição para a Fase 2, evoluir o vínculo paciente ↔ clínica para relação N:N por tenant, garantindo que a desvinculação em uma clínica não apague a conta global do paciente.
- **Sem over-engineering na Fase 1:**
  - Durante o MVP, manter um tenant padrão criado via migration/seed (transparente na UI), mas garantindo que toda nova tabela ou endpoint já nasça pronto para o filtro de tenant.

---

## 2. Compliance de Licenças, Bibliotecas e APIs (Regra Crítica de Distribuição)

### 2.1 Política Estrita de Licenças de Código Aberto
- **Permitido (Whitelist exclusiva):** apenas pacotes e bibliotecas licenciados sob **MIT**, **Apache-2.0**, **BSD-2-Clause**, **BSD-3-Clause** ou **ISC** (ou equivalentes totalmente permissivas sem copyleft, como `0BSD`), garantindo liberdade total para comercialização em código fechado sem royalties ou obrigação de abertura de código-fonte.
- **Estritamente Proibido (Blacklist):** nenhuma dependência sob **GPL**, **AGPL**, **LGPL** ou **SSPL** pode ser adicionada ao projeto (nem em `dependencies`, nem em `devDependencies` que sejam empacotadas ou distribuídas com o produto).
- **Auditoria obrigatória pré-instalação:** antes de sugerir ou instalar qualquer novo pacote via `npm install`, verificar explicitamente o campo `license` no registro npm e checar se ele traz dependências transitivas com copyleft.

### 2.2 Regra de Desenvolvimento Próprio vs. Segurança
- **Desenvolvimento nativo prioritário:** se não existir biblioteca permissiva madura para uma regra de negócio, componente de calendário/agenda, fluxo de fechamento ou elemento de UI, desenvolver a solução nativamente no projeto (TypeScript/React/SQL).
- **Exceção absoluta de segurança:** **nunca** implementar algoritmos próprios de hash de senha, criptografia, geração de tokens ou assinatura JWT. Utilizar sempre bibliotecas consolidadas de mercado sob licença permissiva (`bcryptjs`, `jsonwebtoken`, `uuid` e módulos nativos `node:crypto`).

### 2.3 Zero Dependência de APIs Externas Pagas ou Não Oficiais
- **Proibido:** não integrar gateways pagos obrigatórios, APIs proprietárias com limites bloqueantes para funções centrais nem bibliotecas não oficiais de automação de WhatsApp (risco de banimento de conta e quebra de contrato).
- **Integração com WhatsApp (padrão oficial do projeto):**
  - Toda comunicação via WhatsApp (confirmação de consulta, envio de link 1-clique `/confirmar/[token]` e cobrança/fechamento mensal) deve utilizar **exclusivamente**:
    1. Links diretos `https://wa.me/<numero>?text=<mensagem_codificada>` com texto pré-formatado; e/ou
    2. Cópia rápida para a área de transferência (`navigator.clipboard.writeText`).

### 2.4 Registro de Auditoria de Licenças (Estado Atual do Repositório)
- **Backend (`backend/package.json`) — 100% conforme:** todas as 12 dependências de produção (`bcryptjs`, `cors`, `dotenv`, `express`, `file-saver`, `jsonwebtoken`, `multer`, `pg`, `pg-hstore`, `sequelize`, `uuid`, `xlsx@0.18.5`) e 12 `devDependencies` utilizam exclusivamente `MIT`, `Apache-2.0` ou `BSD-2-Clause`. Zero transitivas com copyleft.
- **Frontend (`frontend/package.json`) — 100% conforme nas diretas, com 2 pontos de atenção documentados:**
  - Todas as 11 dependências diretas (`@emotion/*`, `@mui/*`, `file-saver`, `next`, `react`, `react-dom`, `xlsx@0.18.5`) e 5 `devDependencies` utilizam exclusivamente `MIT` ou `Apache-2.0`.
  - **Atenção 1 — Transitiva opcional do Next.js (`@img/sharp-*`):** o `next` referencia opcionalmente `sharp` para otimização server-side de imagens (`next/image`), cujo pacote binário inclui `libvips` sob `Apache-2.0 AND LGPL-3.0-or-later`. Como mitigação preventiva, `frontend/next.config.js` já define `images: { unoptimized: true }`, eliminando qualquer dependência de `sharp` em runtime e permitindo excluir `@img/sharp-*` em distribuições fechadas.
  - **Atenção 2 — `xlsx@0.18.5` (`Apache-2.0`):** manter restrito à versão sob `Apache-2.0` e utilizar apenas para **exportação** de planilhas geradas pelo próprio sistema (nunca fazer parsing de arquivos `.xlsx` não confiáveis enviados por terceiros sem migrar para alternativa permissiva mantida).

---

## 3. Regras de Negócio e Integridade do Domínio

### 3.1 Datas, Horários e Fuso Horário
- **Formato de tráfego e persistência:**
  - Datas civis de agenda: armazenar como `DATE` no PostgreSQL e trafegar sempre como string ISO **`YYYY-MM-DD`** (`TO_CHAR(data, 'YYYY-MM-DD')`), evitando conversões implícitas para `Date` UTC que causam deslocamento de 1 dia (`D-1`).
  - Horários de sessão: armazenar como `TIME` (`HH:MM:SS`) e exibir como `HH:MM`.
  - Carimbos de auditoria (`criado_em`, `atualizado_em`, `pago_em`, `nota_atualizada_em`): armazenar como `TIMESTAMPTZ` (UTC no banco, formatados para `pt-BR` na interface).
- **Relógio operacional único da clínica:**
  - Toda regra de expiração ou antecedência no backend deve usar `obterAgoraClinica()` em `backend/src/utils/agendaHelpers.ts` com `Intl.DateTimeFormat` no fuso configurado em `TZ_CLINICA` (padrão `America/Sao_Paulo`), garantindo consistência mesmo em servidores hospedados em UTC (como Render).

### 3.2 Integridade da Agenda e Fechamento Automático
- **Bloqueio de datas e horários retroativos (dupla camada — API + UI):**
  - Nenhuma rota de escrita (`POST /agenda/disponibilidade`, `POST /agenda/disponibilidade-lote`, `POST /agenda/reservar`, `POST /agenda/recorrencia`, `POST /agenda/solicitar`, `PUT /agenda/horarios/:id`, `PATCH /agenda/responder/:id`) pode criar, reservar, aprovar ou reagendar horários em datas/períodos já encerrados.
  - **Regra de corte no dia atual:**
    - **Administrador:** bloqueio exato a partir da `hora_inicio` do horário (permite encaixes de última hora até o início da sessão, nunca no passado).
    - **Paciente:** exige **antecedência mínima de 120 minutos (2 horas)** antes da `hora_inicio` (`ANTECEDENCIA_MINIMA_CLIENTE_MINUTOS = 120`), evitando solicitações em cima da hora durante atendimentos.
- **Fechamento automático de agendas encerradas (`status = 'encerrado'`):**
  - Aplicado via *lazy expiration* transacional (`encerrarHorariosExpirados()`) antes de listagens e reservas, garantindo funcionamento confiável inclusive em hospedagens com hibernação (sem depender apenas de cron em memória).
  - Vagas `livre` vencidas mudam automaticamente para `encerrado`.
  - Solicitações `pendente` cujo horário venceu são encerradas/recusadas automaticamente com justificativa padrão, mantendo a fila limpa.
  - **Preservação histórica:** atendimentos `ocupado` (realizados ou agendados) nunca são alterados para `encerrado`; permanecem acessíveis em datas passadas para consulta histórica, marcação de comparecimento (`concluida` / `falta`), evolução privada e controle financeiro.
  - Desmarcar ou encerrar recorrência de um horário já passado define o status como `encerrado` (nunca reabre como `livre`).

### 3.3 Fluxo de Recusa de Solicitações
- Ao recusar uma solicitação (`PATCH /agenda/responder/:id` com `decisao: 'recusado'`), o administrador deve poder:
  1. Escrever uma justificativa personalizada (`mensagem_admin`); ou
  2. Selecionar rapidamente um modelo pré-definido (template de recusa).
- A justificativa registrada fica visível ao paciente no histórico de solicitações, e a vaga retorna para `livre` (se futura) ou `encerrado` (se já expirada).

### 3.4 Fechamento Financeiro Mensal e Regras Configuráveis
- O módulo financeiro é gerencial (sem acoplamento bancário), orientado pelas regras em `configuracoes_clinica`:
  - `modelo_cobranca`: `'mensal'` (padrão) ou `'por_sessao'`;
  - `momento_cobranca`: `'pos_sessao'` (cobra após atendimento concluído) ou `'agendamento'`;
  - `cobrar_falta`: booleano definindo se faltas entram no total cobrável;
  - `chave_pix` e `mensagem_fechamento`: template editável com variáveis dinâmicas.
- Sessões com valor `R$ 0,00` são classificadas como `sem_valor` (nunca geram falsa pendência financeira).
- O endpoint `/agenda/financeiro?mes=YYYY-MM` consolida os lançamentos por paciente no mês, listando datas atendidas, valor total a receber, link direto para WhatsApp (`wa.me`) com resumo consolidado e ação de quitação em lote (`Quitar mês`).

### 3.5 Sigilo de Anotações Clínicas
- O campo `nota_privada` (e `nota_atualizada_em`) pertence exclusivamente ao profissional (`apenasAdmin`).
- **Proibição estrita:** nenhuma rota de paciente (`/agenda/horarios` para cliente, `/agenda/meus-agendamentos`) ou rota pública (`/agenda/confirmar/:token`) pode selecionar ou retornar `nota_privada`, `valor_cobrado_centavos` ou `pagamento_status`.

---

## 4. Padrões de Desenvolvimento, Segurança e UX/UI

### 4.1 Stack Oficial Identificada no Repositório
- **Backend (`/backend`):**
  - Runtime/Linguagem: Node.js + TypeScript `5.7` (`ts-node` + `nodemon` em dev; `tsc` para `dist/` em produção).
  - HTTP & Segurança: Express `4.21`, `cors`, `dotenv`, `jsonwebtoken`, `bcryptjs`, `multer`, `uuid`.
  - Banco de Dados & ORM: **PostgreSQL / Supabase** via Sequelize `6.37` (`dialect: 'postgres'`, `pg`, `pg-hstore`, `sequelize-cli`). **Uso de MySQL/`mysql2` é estritamente proibido.**
  - Exportação: `xlsx@0.18.5` + `file-saver`.
- **Frontend (`/frontend`):**
  - Framework: Next.js `15` (App Router, `output: 'standalone'`), React `19`, TypeScript `5.7`.
  - UI & Ícones: Material UI (MUI) `v7` (`@mui/material`, `@mui/icons-material`, `@mui/material-nextjs`) + `@emotion/react` / `@emotion/styled`.
  - Design System: tokens editoriais estilo Pulso em `frontend/app/globals.css` (`Manrope`, `tabular-nums`, superfícies `24px`, Modo Claro e Modo Escuro via `[data-theme="dark"]` sincronizados com `ThemeRegistry.tsx`).
  - Exportação: `xlsx@0.18.5` + `file-saver`.

### 4.2 Estrutura de Pastas e Convenções de Nomenclatura
```text
sistAgendamento/
├── PROJECT_RULES.md                # Este documento (fonte de verdade)
├── docker-compose.yml              # Orquestração local
├── docker-compose.prod.yml         # Orquestração produção
├── backend/
│   ├── app.ts                      # Express, CORS, middlewares globais e /health
│   ├── server.ts                   # Inicialização da API e teste de conexão DB
│   └── src/
│       ├── config/                 # database.ts, auth.ts, sequelize-cli.cjs
│       ├── controllers/            # Classes singleton (*Controller.ts)
│       ├── database/
│       │   ├── migrations/         # Migrations versionadas e idempotentes
│       │   └── seeders/            # Seeds iniciais
│       ├── middlewares/            # authMiddleware.ts, uploadMiddleware.ts
│       ├── models/                 # Models Sequelize tipados em PascalCase PT-BR
│       ├── routes/                 # Rotas agrupadas por recurso (*Routes.ts)
│       ├── uploads/                # Arquivos locais (não versionar sensíveis)
│       └── utils/                  # Helpers de domínio (agendaHelpers.ts)
└── frontend/
    ├── app/                        # App Router (layout.tsx, page.tsx, globals.css, confirmar/[token]/)
    └── src/
        ├── components/             # Telas, shell, CommandPalette, ThemeRegistry e subpasta agenda/
        ├── lib/                    # api.ts, agendaTempo.ts, exportarExcel.ts
        └── types/                  # Contratos TypeScript compartilhados (index.ts)
```

- **Convenções de Backend:**
  - Controllers em `backend/src/controllers/` estruturados como **classes** com métodos `async` retornando `Promise<Response>` e exportados como instância única (`export default new XController()`).
  - Validar campos obrigatórios no início de cada método antes de abrir transações ou consultar o banco.
  - Envolver operações de banco em `try/catch`, registrar falhas com `console.error(...)` e responder ao cliente sempre com mensagens claras em Português no formato `{ message: "..." }` (nunca vazar stack traces ou erros internos de SQL).
  - Operações compostas (reservas, recorrências, exclusões, fechamento em lote) devem usar `sequelize.transaction()` com `FOR UPDATE` quando houver risco de corrida (double-booking).
  - Models em `backend/src/models/` em `PascalCase` em Português (`Usuario`, `PerfilUsuario`, `HorarioDisponivel`, `Agendamento`, `Servico`, `ConfiguracaoClinica`) com tipagem TypeScript explícita.

### 4.3 Segurança no Backend e Banco de Dados
- **Senhas e contas:**
  - Sempre normalizar e-mails com `.trim().toLowerCase()` e senhas com `.trim()` tanto no cadastro/edição quanto no login.
  - Armazenar exclusivamente hash `bcryptjs` em `senha_hash` (nunca texto puro e nunca retornar `senha_hash` em respostas HTTP).
  - Validar `ativo = true` na autenticação; contas arquivadas devem ser recusadas no login.
- **Autenticação e Autorização:**
  - Configuração JWT centralizada em `backend/src/config/auth.ts` (`JWT_SECRET`, `JWT_EXPIRES_IN` padrão `20m`).
  - Payload mínimo padronizado: `id`, `email`, `nome`, `perfil`, `perfil_usuario_id`, `tipo` (e futuramente `tenant_id`).
  - Proteger rotas privadas com `verificarLogin` e rotas administrativas com `apenasAdmin` (`backend/src/middlewares/authMiddleware.ts`).
- **Supabase / PostgreSQL:**
  - Habilitar **Row Level Security (RLS)** em todas as tabelas expostas no schema `public`.
  - **Nunca** expor `DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` ou `JWT_SECRET` no frontend ou em variáveis `NEXT_PUBLIC_*`.

### 4.4 UX/UI — Princípio da Divulgação Progressiva
- **Tela inicial limpa e acionável:** o painel abre na visão executiva **Início** (saudação contextual, 4 KPIs clicáveis, agenda do dia/próximas, alertas imediatos e pulso financeiro do mês), sem poluição visual.
- **Organização hierárquica:**
  - Navegação lateral agrupada em **Rotina** (`Início`, `Agenda`, `Solicitações` com badge vivo) e **Gestão** (`Pacientes`, `Serviços`, `Financeiro`, `Configurações`).
  - Ações secundárias e detalhadas vivem em **gavetas laterais (drawers)** (`SessaoDrawer`, drawer de histórico do paciente) e **modais dedicados** (`AgendaModais`, `CommandPalette` via `Ctrl+K`), mantendo os cards de horário limpos e escaneáveis.
  - Suporte nativo a **Modo Claro e Modo Escuro** persistido em `localStorage`, navegação por teclado (`Esc`, `Ctrl+K`, setas) e respeito a `prefers-reduced-motion`.

---

## 5. Padrões de Implantação (Deploy) e Manutenção

### 5.1 Configuração 100% por Variáveis de Ambiente
- **Zero hardcode:** nenhuma URL de produção, porta fixa obrigatória, credencial, segredo JWT ou lista de origens CORS de produção pode ficar fixa no código-fonte.
- **Manutenção de `.env.example`:** qualquer nova variável adicionada ao código deve ser documentada imediatamente em `backend/.env.example` e/ou `frontend/.env.example` (sem nunca commitar arquivos `.env` reais).
- **Variáveis obrigatórias do projeto:**
  - **Backend (`backend/.env`):**
    - `PORT` (padrão `3001`)
    - `DATABASE_URL` (PostgreSQL local ou Supabase Session Pooler/Direct)
    - `DATABASE_SSL` (`true` em produção/Supabase, `false` local)
    - `JWT_SECRET` (segredo forte único em produção)
    - `JWT_EXPIRES_IN` (padrão `20m`)
    - `FRONTEND_URL` (origens permitidas no CORS, separadas por vírgula, sem barra final)
    - `TZ_CLINICA` (fuso operacional da clínica, padrão `America/Sao_Paulo`)
  - **Frontend (`frontend/.env.local`):**
    - `NEXT_PUBLIC_API_URL` (URL base da API backend)

### 5.2 Evolução Segura de Banco de Dados
- Toda alteração de estrutura (novas tabelas, colunas, constraints, índices ou ajustes de dados) deve ser versionada como migration em `backend/src/database/migrations/` com prefixo temporal (`YYYYMMDDHHMMSS-descricao.js`).
- **Idempotência obrigatória:** migrations devem usar `IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS` ou blocos `DO $$ ... END $$;` sempre que possível, garantindo aplicação segura em bancos já existentes (como Supabase em produção) **sem perda de dados**.
- Antes de subir código que dependa de nova coluna ou constraint para produção, aplicar primeiro a migration/SQL correspondente no banco de produção.

### 5.3 Build, Verificação e Hospedagem Padrão
- **Scripts oficiais:**
  - **Backend:**
    - Desenvolvimento: `npm run dev` (porta `3001`)
    - Build de produção: `npm run build` (`tsc` → `dist/`)
    - Inicialização produção: `npm start` (`node dist/server.js`)
    - Migrations/Seeds: `npm run migrate` / `npm run seed`
  - **Frontend:**
    - Desenvolvimento: `npm run dev` (porta `3000`)
    - Verificação de tipos: `npx tsc --noEmit` *(preferir durante `next dev` ativo para não sobrescrever `.next/`)*
    - Build de produção: `npm run build` (`next build`)
    - Inicialização produção: `npm start`
- **Infraestrutura padrão suportada:**
  - **Render (Backend):** Root Directory `backend`, Build `npm install --include=dev && npm run build`, Start `npm start`, health check em `GET /health`.
  - **Vercel (Frontend):** Root Directory `frontend`, Framework Preset `Next.js`, variável `NEXT_PUBLIC_API_URL`.
  - **Docker:** `docker-compose.yml` (local) e `docker-compose.prod.yml` (produção com Nginx/standalone).
- **Fluxo de entrega:** validar localmente (TypeScript + testes de API + interface), aplicar migrations no ambiente alvo quando houver mudança de schema e só então publicar em `main`.
