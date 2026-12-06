# Especificações do Projeto — Sistema de Controle de Pagamentos da Atlética

> **Propósito deste conjunto de documentos:** Servir como Fonte da Verdade (*Source of Truth*) modular (*Docs-as-Code*) de regras de negócio, arquitetura e modelagem de dados para orientar o desenvolvimento (humano e assistido por LLMs).

---

## Mapa das Especificações

| # | Módulo | Conteúdo Principal |
|---|---|---|
| 01 | [Visão Geral e Arquitetura](./01-visao-geral-e-arquitetura.md) | Objetivo do sistema, stack Next.js + Supabase, Modelo B de pastas e diretrizes de UI |
| 02 | [Perfis e Permissões (RBAC)](./02-perfis-e-permissoes-rbac.md) | Regras de acesso e capacidades do Tesoureiro (Admin) e do Aluno (Membro) |
| 03 | [Regras de Negócio Financeiras](./03-regras-financeiras.md) | Status de parcelas/pagamentos, trava de 1 envio por vez, limite de 3 pagamentos, cascata e saldo positivo/negativo |
| 04 | [PIX Estático (Padrão BR Code)](./04-pix-estatico-brcode.md) | Geração local gratuita de QR Code PIX, Pix Copia e Cola e identificador `txid` |
| 05 | [Armazenamento e Retenção](./05-armazenamento-e-retencao.md) | Formatos e limites de upload (WebP/PDF), organização no Storage e política de backup/expurgo aos 90% |
| 06 | [Modelagem de Dados (PostgreSQL)](./06-modelagem-de-dados.md) | Esquema das 6 tabelas, View de situação, triggers, funções transacionais RPC e segurança RLS |

---

## Documentos Relacionados
* [Mapa de Funcionalidades e Backlog](../FUNCIONALIDADES.md)
* [Ideia Original do Projeto](../Ideia.txt)
* [Schema SQL Completo (Supabase)](../../supabase/schema.sql)
