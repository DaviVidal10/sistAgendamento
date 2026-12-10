---
trigger: always_on
---

# Padrão de Trabalho — Projeto sistAgendamento

Sempre siga integralmente a skill do projeto definida em `.agents/skills/meu-stack-desenvolvimento/SKILL.md` ao planejar, criar, alterar ou revisar código no repositório `sistAgendamento`.

## Regras Obrigatórias (Resumo Rápido)

1. **Stack Alvo:**
   - **Frontend:** Next.js 15 (App Router), TypeScript 5, Material UI (MUI) v7 (`@mui/icons-material`), `@emotion/react`, `@emotion/styled`, `xlsx` + `file-saver`.
   - **Backend:** Node.js + TypeScript, Express 4, Sequelize 6 (`sequelize-cli`, dialeto `postgres` com `pg`/`pg-hstore`), **Supabase (PostgreSQL)** em vez de MySQL, JWT (`jsonwebtoken`) + `bcryptjs`, Multer, `xlsx` + `file-saver`, Nodemon + `ts-node`.
   - **Infraestrutura:** Docker (`docker-compose.yml`, `docker-compose.prod.yml`), Nginx no frontend em produção.

2. **Banco de Dados (Supabase / PostgreSQL):**
   - Nunca usar MySQL ou `mysql2`; utilizar **Supabase (PostgreSQL)** via `DATABASE_URL` com SSL quando necessário.
   - Habilitar RLS em tabelas expostas no schema `public` do Supabase e nunca expor `DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` ou `JWT_SECRET` no frontend.

3. **Padrões de Backend:**
   - Controllers em `/src/controllers/` como classes com métodos `async` retornando `Promise<Response>`, exportados como instância única (`export default new XController()`).
   - Validar campos obrigatórios no início do controller; usar `try/catch`, logar com `console.error` e retornar mensagens genéricas em Português no formato `{ message: "..." }`.
   - Autenticação JWT centralizada em `/src/config/auth.ts` (`JWT_SECRET`, `JWT_EXPIRES_IN` padrão `20m`), payload com `id`, `email`, `perfil`, `perfil_usuario_id`, verificação de `ativo: true`, senha em `senha_hash` (`bcryptjs`) e email normalizado (`.trim().toLowerCase()`).
   - Models Sequelize em `/src/models/` com tipagem TypeScript explícita, associações nos próprios models e nomenclatura em `PascalCase` em Português (ex.: `Usuario`, `PerfilUsuario`).