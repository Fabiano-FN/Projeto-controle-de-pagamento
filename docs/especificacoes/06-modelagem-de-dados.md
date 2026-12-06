# 06. Diretrizes de Modelagem de Dados (PostgreSQL / Supabase)

> [← Voltar ao Índice de Especificações](./ESPECIFICACOES.md)

---

Para suportar pagamentos parciais (máx. 3 por parcela), cascata em parcelas futuras, saldo remanescente e auditoria, o banco PostgreSQL segue esta estrutura relacional (implementada em [supabase/schema.sql](../../supabase/schema.sql)):

## 1. `perfis` (vinculada a `auth.users` do Supabase)
* `id` (UUID, PK), `nome_completo`, `cpf` (Unique, nullable para criação do 1º admin via Dashboard), `email`, `matricula_ou_turma`, `role` (`'admin' | 'aluno'`), `precisa_trocar_senha` (Boolean, default `true`), `saldo_credito` (Numeric(10,2), default `0.00` — aceita valores positivos, zero ou **negativos** quando o 3º pagamento de uma parcela for menor que o restante), `ativo` (Boolean, default `true` — alunos com histórico são desativados e não excluídos), `created_at`.
* *(Nota de Segurança: O aluno não possui permissão de `UPDATE` direto em `perfis`; a marcação de troca de senha ocorre via função RPC `marcar_senha_trocada()`).*

## 2. `parcelas` (Cobranças geradas individualmente, em lote, carnê ou recorrência)
* `id` (UUID, PK), `aluno_id` (FK -> `perfis.id`), `descricao` (ex: "Mensalidade Outubro/2026"), `mes_referencia` (ex: `'2026-10'`), `valor_original` (Numeric(10,2)), `valor_pago_acumulado` (Numeric(10,2), default `0.00`), `data_vencimento` (Date), `status` (`'pendente' | 'pago'`), `lote_id` (UUID opcional para rastrear lançamentos em lote/carnê), `regra_recorrencia_id` (UUID opcional FK -> `regras_recorrencia.id`), `criado_por` (FK -> `perfis.id`), `created_at`.
* *(Nota: O estado "Atrasado" é calculado via View SQL `vw_parcelas_situacao` considerando o fuso `America/Sao_Paulo` quando `status = 'pendente'` e `data_vencimento < data_atual_brasilia`).*

## 3. `pagamentos` (Envio do comprovante pelo aluno)
* `id` (UUID, PK), `aluno_id` (FK -> `perfis.id`), `parcela_alvo_inicial_id` (FK -> `parcelas.id`, opcional), `valor_informado` (Numeric(10,2) — atualizado apenas se o tesoureiro corrigir o valor no momento da recusa), `data_pagamento` (Date, validada no fuso `America/Sao_Paulo`), `comprovante_path` (Text), `comprovante_mime_type` (`'image/webp' | 'application/pdf'`), `comprovante_tamanho_bytes` (Int), `comprovante_hash` (Text, opcional, SHA-256 para detecção de comprovantes duplicados), `arquivo_excluido` (Boolean, default `false` — ao mudar para `true`, um trigger grava automaticamente `EXCLUSAO_COMPROVANTE` em `logs_auditoria`), `status_validacao` (`'aguardando' | 'aprovado' | 'recusado'`), `motivo_recusa` (Text, nullable), `avaliado_por` (FK -> `perfis.id`, nullable), `data_avaliacao` (Timestamptz, nullable), `created_at`.
* *(Nota: Existe um índice único parcial por `aluno_id` onde `status_validacao = 'aguardando'`, garantindo no banco que o aluno só pode ter 1 pagamento em análise por vez. A aprovação e a recusa são executadas exclusivamente via funções transacionais `aprovar_pagamento(p_pagamento_id)` e `recusar_pagamento(p_pagamento_id, p_motivo, p_valor_corrigido)`).*

## 4. `alocacoes_pagamento` (Tabela associativa N:N entre Pagamentos/Saldo e Parcelas)
* `id` (UUID, PK), `parcela_id` (FK -> `parcelas.id`), `pagamento_id` (FK -> `pagamentos.id`, nullable se veio de saldo anterior), `tipo_origem` (`'comprovante' | 'saldo_credito'`), `valor_alocado` (Numeric(10,2)), `created_at`.
* *(Garante a regra de até 3 pagamentos por parcela contando quantas alocações existem para um `parcela_id`, e permite que 1 pagamento quite N parcelas em ordem cronológica).*

## 5. `logs_auditoria` (Trilha imutável de ações críticas)
* `id` (UUID, PK), `ator_id` (FK -> `perfis.id`), `acao` (ex: `'APROVACAO_PAGAMENTO'`, `'RECUSA_PAGAMENTO'`, `'EXCLUSAO_COMPROVANTE'`, `'LANCAMENTO_LOTE'`, `'CADASTRO_ALUNO'`, `'RESET_SENHA_PROVISORIA'`, `'EDICAO_ALUNO'`, `'EDICAO_PARCELA'`, `'EXCLUSAO_PARCELA'`), `entidade_afetada` (Text), `entidade_id` (UUID), `detalhes_json` (JSONB), `created_at`.

## 6. `configuracoes_atletica` (Dados do PIX Estático da Atlética)
* `id` (Int, PK, registro único), `chave_pix` (Text), `tipo_chave` (`'cpf' | 'cnpj' | 'email' | 'telefone' | 'aleatoria'`), `nome_beneficiario` (Text, máx. 25 caracteres sem acento para padrão BR Code), `cidade_beneficiario` (Text, máx. 15 caracteres), `updated_at`, `atualizado_por` (FK -> `perfis.id`).

## 7. `regras_recorrencia` (Cobranças Automáticas Mensais — `pg_cron`)
* `id` (UUID, PK), `descricao_base` (Text, 3..80 chars), `valor_original` (Numeric(10,2)), `dia_vencimento` (Int `1..28`), `turma_filtro` (Text, nullable — `null` aplica a todos os alunos ativos), `mes_inicio` (`YYYY-MM`), `mes_fim` (`YYYY-MM`, nullable para cobrança contínua), `ativa` (Boolean, default `true`), `ultima_execucao_mes` (`YYYY-MM`, nullable), `criado_por` (FK -> `perfis.id`), `created_at`.
* *(Execução automática via `pg_cron` todo dia 1º às 08h00 BRT chamando a função idempotente `processar_regras_recorrencia()`, além de execução manual sob demanda pelo Tesoureiro).*
