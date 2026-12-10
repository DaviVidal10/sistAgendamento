---
name: meu-stack-desenvolvimento
description: "Padrão de arquitetura, stack tecnológico, estrutura de pastas, convenções de código, autenticação JWT, Sequelize com Supabase (PostgreSQL), Docker e scripts do projeto sistAgendamento. Use sempre ao criar, alterar, refatorar ou revisar qualquer funcionalidade de backend, frontend, banco de dados ou infraestrutura neste projeto."
---

# Skill: Meu Stack de Desenvolvimento (Supabase / PostgreSQL)

## Visão Geral

Este projeto segue uma arquitetura fullstack utilizando **Next.js** no frontend e **Node.js + Express + TypeScript** no backend, com banco de dados **Supabase (PostgreSQL)** via **Sequelize ORM** (dialeto `postgres` com driver `pg`). Os projetos são containerizados com **Docker**.

---

## Estrutura de Pastas

### Backend (`/backend`)

```text
backend/
├── src/
│   ├── config/          # Configurações (auth, database / supabase)
│   ├── controllers/     # Lógica de negócio por entidade
│   ├── database/
│   │   ├── migrations/  # Migrations do Sequelize (PostgreSQL / Supabase)
│   │   └── seeders/     # Seeders do Sequelize
│   ├── middlewares/     # Middlewares Express (auth, validação, etc.)
│   ├── models/          # Models Sequelize (TypeScript)
│   ├── routes/          # Definição de rotas Express
│   └── uploads/         # Arquivos enviados via multer (ou integração com Supabase Storage)
├── app.ts               # Configuração do Express
├── server.ts            # Entry point
├── .env
├── .sequelizerc
├── dockerfile
├── nodemon.json
├── tsconfig.json
└── package.json
```

### Frontend (`/frontend`)

```text
frontend/
├── app/                 # App Router do Next.js
├── src/
│   ├── components/      # Componentes React reutilizáveis
│   ├── lib/             # Utilitários, helpers, configurações
│   └── types/           # Tipos TypeScript globais
├── public/              # Assets estáticos
├── nginx/               # Configuração Nginx para produção
├── .env.local
├── next.config.js
├── tsconfig.json
└── package.json
```

### Raiz do Projeto (`/`)

```text
/
├── docker-compose.yml
├── docker-compose.prod.yml
├── backend.env
├── frontend.env
├── frontend.env.example
└── README.md
```

---

## Stack Tecnológico

### Backend

| Categoria | Tecnologia |
| --- | --- |
| Runtime | Node.js + TypeScript |
| Framework | Express 4 |
| ORM | Sequelize 6 + `sequelize-cli` (dialeto `postgres`) |
| Banco de Dados | **Supabase (PostgreSQL)** via `pg` + `pg-hstore` (e `@supabase/supabase-js` opcional para Storage/serviços Supabase) |
| Autenticação | JWT (`jsonwebtoken`) + `bcryptjs` |
| Upload de arquivos | Multer (ou Supabase Storage) |
| Exportação | `xlsx` + `file-saver` |
| Dev | Nodemon + `ts-node` |

### Frontend

| Categoria | Tecnologia |
| --- | --- |
| Framework | Next.js 15 (App Router) |
| UI | Material UI (MUI) v7 + `@mui/icons-material` |
| Estilização | `@emotion/react` + `@emotion/styled` |
| Exportação | `xlsx` + `file-saver` |
| Linguagem | TypeScript 5 |

---

## Banco de Dados: Supabase (PostgreSQL)

O banco de dados padrão deste projeto é o **Supabase (PostgreSQL)** em substituição ao MySQL:

- **Dialeto e Drivers:** usar `dialect: "postgres"` no Sequelize com os pacotes `pg` e `pg-hstore` (nunca `mysql2`).
- **Conexão:** configurar via `DATABASE_URL` em `/src/config/database.ts` (ou `database.js` compatível com `sequelize-cli`), utilizando a URI do Supabase (Session Pooler na porta `5432` ou conexão direta para migrations DDL).
- **SSL:** habilitar SSL na configuração de produção/cloud do Sequelize (`dialectOptions: { ssl: { require: true, rejectUnauthorized: false } }` ou certificado CA do Supabase).
- **Segurança Supabase:**
  - Habilitar **RLS (Row Level Security)** em todas as tabelas criadas no schema `public` (para evitar exposição acidental via Data API do Supabase).
  - Nunca expor `DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` ou `JWT_SECRET` no frontend ou em variáveis `NEXT_PUBLIC_*`.
  - Caso utilize `@supabase/supabase-js` no backend (ex.: Storage), usar `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` somente no servidor.

---

## Padrões de Código

### Controllers (Backend)

- Organizados por entidade em `/src/controllers/`
- Implementados como classes com métodos assíncronos
- Exportados como instância única (`export default new XController()`)
- Retornam sempre `Promise<Response>`
- Tratamento de erro com `try/catch` e `console.error`
- Respostas padronizadas com `{ message: "..." }` + dados relevantes

Exemplo de estrutura:

```typescript
import { Request, Response } from "express";

class EntidadeController {
  async listar(req: Request, res: Response): Promise<Response> {
    try {
      // lógica
      return res.status(200).json({ message: "Entidades listadas com sucesso.", data: resultado });
    } catch (error) {
      console.error("Erro ao listar:", error);
      return res.status(500).json({ message: "Erro ao listar entidade." });
    }
  }
}

export default new EntidadeController();
```

### Autenticação

- JWT com configuração centralizada em `/src/config/auth.ts`
- `JWT_SECRET` e `JWT_EXPIRES_IN` via variáveis de ambiente
- Expiração padrão: `20m`
- Token inclui: `id`, `email`, `perfil`, `perfil_usuario_id`
- Validação de usuário com campo `ativo: true` no Sequelize
- Senha armazenada como `senha_hash` (`bcryptjs`)
- Emails normalizados com `.trim().toLowerCase()`

### Models (Sequelize + PostgreSQL/Supabase)

- Localizados em `/src/models/`
- TypeScript com tipagem explícita
- Associações declaradas nos próprios models
- Nomenclatura em `PascalCase` (ex.: `Usuario`, `PerfilUsuario`)
- Usar tipos compatíveis com PostgreSQL no Sequelize (`DataTypes.INTEGER`, `DataTypes.STRING`, `DataTypes.BOOLEAN`, `DataTypes.UUID`, `DataTypes.JSONB`, etc.)

### Rotas

- Localizadas em `/src/routes/`
- Agrupadas por entidade
- Middlewares de autenticação aplicados por rota ou grupo de rotas

---

## Variáveis de Ambiente

- **Backend:** `.env` na raiz do `/backend`
  - Exemplos principais: `PORT`, `DATABASE_URL` (URI PostgreSQL do Supabase), `JWT_SECRET`, `JWT_EXPIRES_IN=20m`, `FRONTEND_URL`, e opcionalmente `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY`.
- **Frontend:** `.env.local` na raiz do `/frontend`
- **Docker:** utiliza `backend.env` e `frontend.env` na raiz do projeto (com `frontend.env.example` versionado).

---

## Convenções Gerais

- **Idioma do código:** Português para nomes de entidades do domínio (ex.: `Usuario`, `PerfilUsuario`, `senha_hash`).
- **Mensagens da API:** sempre em Português.
- **Validação inicial:** sempre verificar campos obrigatórios no início do controller.
- **Tratamento de erros:** retornar mensagens genéricas para o cliente (nunca expor stack traces ou detalhes internos do banco/servidor).
- **Logs no servidor:** utilizar `console.error` para registrar erros no servidor.

---

## Docker

- **Desenvolvimento:** `docker-compose.yml` (conectado ao Supabase via `DATABASE_URL` no `backend.env`, sem serviço MySQL).
- **Produção:** `docker-compose.prod.yml`
- **Frontend em produção:** servido com **Nginx** (`/frontend/nginx/`).

---

## Scripts Úteis do Backend

```bash
npm run dev                                          # Inicia com nodemon
npm run migrate                                      # Roda migrations no Supabase (PostgreSQL)
npm run seed                                         # Roda seeders
npm run reset:db                                     # Undo all + migrate + seed
npm run migration:generate -- --name NomeDaMigration # Cria nova migration
npm run seed:generate -- --name NomeDoSeeder         # Cria novo seeder
```