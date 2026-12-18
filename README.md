# Rede Solidária — Campanhas de Doação

Sistema web completo para gestão de campanhas de arrecadação, pontos de coleta e acompanhamento de doações, construído com **Django REST Framework** (`backend/`) e **React + Vite** (`frontend/`).

## Endereços (Deploy)

- **Serviço (API):** `<URL_DA_API>/api/`
- **Documentação Swagger:** `<URL_DA_API>/api/docs/`
- **Cliente Web (Vercel):** `<URL_DO_FRONTEND>`

## Contas de teste (`seed_dados`)

| Perfil | E-mail (`username`) | Senha |
|--------|---------------------|-------|
| Administrador (`is_staff=True`) | `admin@doacao.org` | `Admin@1234` |
| Doador 1 | `maria@doacao.org` | `Doador@1234` |
| Doador 2 | `joao@doacao.org` | `Doador@1234` |
| Doador 3 | `ana@doacao.org` | `Doador@1234` |

## Estrutura do repositório

```text
backend/     # API REST em Django + DRF (config/, app/, manage.py, requirements.txt)
frontend/    # Aplicação web em React + Vite (src/, vercel.json, package.json)
docs/        # Especificações originais do projeto
```

## Como rodar localmente

### 1. Backend (`/backend`)

```powershell
cd backend
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
python manage.py migrate
python manage.py seed_dados
python manage.py runserver
```

- API disponível em `http://127.0.0.1:8000/api/`
- Swagger disponível em `http://127.0.0.1:8000/api/docs/`
- Django Admin disponível em `http://127.0.0.1:8000/admin/`

Para rodar os testes automatizados da API:

```powershell
python manage.py test app
```

### 2. Frontend (`/frontend`)

```powershell
cd frontend
npm install
copy .env.example .env
npm run dev
```

- App web disponível em `http://localhost:5173`

## Principais funcionalidades

- **Visitante:** listagem de campanhas por situação (`Ativas`, `Em breve`, `Encerradas`), filtros por categoria, busca e ordenação, detalhe da campanha com gráfico de evolução diária e mural de doações respeitando anonimato, além da consulta de pontos de coleta e campanhas vinculadas.
- **Doador:** cadastro, login JWT com renovação automática de token, perfil, alteração de senha, registro/edição/cancelamento de doações em campanhas ativas e resumo pessoal por categoria.
- **Administrador:** confirmação de recebimento com quantidade efetivamente entregue (doações atrasadas em destaque), cancelamento, criação/edição/exclusão de campanhas com upload de imagem e gerenciamento completo de pontos de coleta.
