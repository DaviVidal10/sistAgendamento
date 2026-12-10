# sistAgendamento

Sistema fullstack de agendamento de consultas, gestão de pacientes, serviços, financeiro e confirmações por WhatsApp, estruturado conforme o padrão de arquitetura do projeto (`.agents/skills/meu-stack-desenvolvimento/SKILL.md`).

## Stack Tecnológico

- **Frontend (`/frontend`):** Next.js 15 (App Router), React 19, TypeScript 5, Material UI (MUI) v7 (`@mui/icons-material`), `@emotion/react`, `@emotion/styled`, `xlsx` + `file-saver`.
- **Backend (`/backend`):** Node.js + TypeScript, Express 4, Sequelize 6 (`sequelize-cli`, dialeto `postgres`), **Supabase (PostgreSQL)** via `pg` + `pg-hstore`, JWT (`jsonwebtoken`, expiração padrão `20m`) + `bcryptjs`, Multer, `xlsx` + `file-saver`.
- **Infraestrutura:** Docker (`docker-compose.yml` para desenvolvimento, `docker-compose.prod.yml` com Nginx para produção).

## Configuração Rápida

### 1. Variáveis de ambiente

- Backend: configure `backend/.env` a partir de `backend/.env.example` (informando `DATABASE_URL` do Supabase e `JWT_SECRET`).
- Frontend: configure `frontend/.env.local` a partir de `frontend/.env.example`.
- Docker: configure `backend.env` e `frontend.env` na raiz a partir dos arquivos `.example`.

### 2. Migrations e Seeders (Supabase / PostgreSQL)

```bash
cd backend
npm install
npm run migrate
npm run seed
```

### 3. Desenvolvimento local

```bash
# Terminal 1 — Backend (porta 3001)
cd backend
npm run dev

# Terminal 2 — Frontend (porta 3000)
cd frontend
npm run dev
```

### 4. Docker

```bash
# Desenvolvimento
docker compose up --build

# Produção (com Nginx)
docker compose -f docker-compose.prod.yml up -d --build
```