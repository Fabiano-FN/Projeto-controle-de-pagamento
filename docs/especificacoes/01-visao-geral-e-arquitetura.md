# 01. Visão Geral do Sistema e Arquitetura

> [← Voltar ao Índice de Especificações](./ESPECIFICACOES.md)

---

## 1. Visão Geral do Sistema
Aplicação Web Serverless gratuita e de código aberto para gerenciar mensalidades, cobranças, comprovantes de pagamento e saldo de alunos de uma Atlética de Medicina. O sistema possui controle de acesso baseado em perfis (**Tesoureiro/Admin** e **Aluno/Membro**) e trilha completa de auditoria financeira.

---

## 2. Stack Tecnológica e Arquitetura

* **Arquitetura:** Aplicação Web Moderna Serverless (Fullstack), estruturada diretamente na raiz do repositório segundo o **Modelo B (Feature-Based / Modular + Route Groups do Next.js)**:
  * `src/app/(auth)/` e `src/app/(painel)/`: Páginas enxutas separadas por *Route Groups* (os parênteses organizam as pastas sem alterar as URLs finais `/login`, `/primeiro-acesso`, `/redefinir-senha`, `/admin` e `/aluno`).
  * `src/features/{modulo}/`: Módulos de negócio isolados (`auth`, `alunos`, `parcelas`, `configuracoes`, `pagamentos`), contendo seus próprios `components/`, `actions/` e `validations/`.
  * `src/components/ui/`: Componentes visuais base do `shadcn/ui`.
  * `src/lib/`: Clientes de infraestrutura (`supabase/`) e utilitários globais.
* **Frontend & Rotas de API (BFF):** Next.js (App Router) + React + TypeScript, com segregação de rotas por perfil (`/login`, `/primeiro-acesso`, `/redefinir-senha`, `/admin` e `/aluno`).
* **Estilização & UI:** Tailwind CSS + **shadcn/ui** (componentes acessíveis copiados para `src/components/ui/`, seguindo abordagem **D + A**: estrutura planejada via wireframe simples + blocos padronizados do shadcn/ui, com foco Mobile-first para os alunos e painel produtivo para o Tesoureiro).
* **Backend-as-a-Service (BaaS):** Supabase
  * **Banco de Dados:** PostgreSQL (Relacional / SQL).
  * **Autenticação:** Supabase Auth (E-mail/Senha com flag de troca obrigatória de senha no primeiro acesso, recuperação de senha via link por e-mail e reset manual de senha provisória pelo Tesoureiro).
  * **Segurança de Dados:** Row Level Security (RLS) ativo em todas as tabelas.
  * **Armazenamento de Arquivos:** Supabase Storage (Bucket privado para comprovantes, organizado virtualmente por `ano-mes/aluno_id/`).
* **Backup & Retenção:** Funcionalidade de exportação/backup local de arquivos pelo Tesoureiro e limpeza de comprovantes antigos quando o Storage atingir $\ge 90\%$ da cota gratuita (1 GB).
