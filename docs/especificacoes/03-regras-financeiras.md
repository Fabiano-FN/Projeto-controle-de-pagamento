# 03. Regras de Negócio Financeiras (Core Domain)

> [← Voltar ao Índice de Especificações](./ESPECIFICACOES.md)

---

## 1. Status de uma Parcela (Cobrança)
Uma parcela possui um `valor_original` (ex: R$ 100,00), um `valor_pago_acumulado` (soma exata apenas dos pagamentos **aprovados** vinculados a ela) e uma `data_vencimento`.

1. **Pendente:** `status == 'pendente'` (`valor_pago_acumulado < valor_original`) e `data_atual <= data_vencimento`. (Mesmo que haja pagamento parcial aprovado ou pagamento aguardando aprovação, a parcela segue constando como pendente do valor restante).
2. **Atrasado:** `status == 'pendente'` (`valor_pago_acumulado < valor_original`) e `data_atual > data_vencimento`.
3. **Pago:** `status == 'pago'` (atingido quando `valor_pago_acumulado == valor_original` **ou** quando o 3º pagamento aprovado é menor que o valor restante e a diferença é transferida para o saldo negativo do aluno, mantendo `valor_pago_acumulado < valor_original`).

> **Trava de 1 Pagamento por Vez:** O aluno só pode ter **1 pagamento com status `Aguardando Aprovação` por vez**. Enquanto o tesoureiro não aprovar ou recusar o envio atual, o sistema bloqueia o envio de novos comprovantes pelo aluno.

---

## 2. Status de um Pagamento (Transação/Comprovante)
1. **Aguardando Aprovação (Em Análise):** Estado inicial assim que o aluno envia o comprovante. **Ainda não abate** o valor definitivo da parcela até que o tesoureiro valide.
2. **Aprovado:** Validado pelo tesoureiro. O valor abatido é **exatamente o `valor_informado` pelo aluno** (o tesoureiro não edita valores na aprovação). Dispara a regra de abatimento em cascata e saldo (Seção 3). Registra metadados de auditoria (`avaliado_por`, `data_avaliacao`).
3. **Recusado (Negado):** Rejeitado pelo tesoureiro (com justificativa). Caso o pagamento seja de um valor diferente do comprovante, **o tesoureiro pode atualizar o `valor_informado` do envio (somente quando recusado)**, registrando na auditoria o valor original e o valor corrigido. Não abate valores nas parcelas. O comprovante permanece salvo como evidência de rejeição, mas habilita a opção para o tesoureiro excluí-lo do Storage posteriormente.

---

## 3. Abatimento, Pagamento Parcial, Cascata e Saldo do Aluno
Para conciliar a regra de *"O pagamento gera saldo que abate parcelas"* com *"Até 3 pagamentos por parcela"* e *"Excedente desconta parcelas futuras"*:

1. **Limite de 3 Pagamentos por Parcela e Saldo Negativo no 3º Pagamento:**
   * Uma parcela pode receber no máximo **3 alocações de pagamento**.
   * Caso o **3º pagamento** da parcela alvo seja **menor** que o valor restante (`valor_pendente`), a parcela é encerrada como `Pago` (mantendo `valor_pago_acumulado` com a soma real paga, ou seja, `valor_pago_acumulado < valor_original`) e a diferença faltante (`valor_pendente - valor_3o_pagamento`) é abatida de `saldo_credito` do aluno, **gerando saldo negativo**.
   * **Quitação Automática do Saldo Negativo no Próximo Pagamento:** Caso o aluno possua `saldo_credito < 0` (saldo negativo) ao ter um novo pagamento aprovado, o sistema **primeiro utiliza o valor do pagamento para abater/zerar esse saldo negativo** e, em seguida, aplica o valor restante na parcela alvo e nas demais parcelas em aberto. Se o pagamento for 100% consumido para cobrir o saldo negativo anterior (`valor_restante == 0`), ele apenas abate o saldo negativo e **não consome** uma das 3 tentativas da parcela alvo.
2. **Pagamento Excedente (Efeito Cascata Cronológico):**
   * Se o aluno enviar um pagamento cujo valor aprovado supere o `valor_pendente` da parcela atual, o sistema quita a parcela atual (`Pago`) e aplica o valor excedente nas **próximas parcelas em aberto do aluno, em ordem cronológica de vencimento** (`data_vencimento ASC`).
   * Se durante a cascata uma parcela futura já possuir 2 pagamentos parciais e o excedente restante não for suficiente para quitá-la, a cascata para naquele ponto e a sobra vai para o `saldo_credito` do aluno.
3. **Geração de Saldo Positivo (Crédito):**
   * Se após quitar todas as parcelas pendentes existentes ainda sobrar valor do pagamento, esse excedente é somado ao campo `saldo_credito` no cadastro do aluno.
4. **Uso Automático do Saldo em Lançamentos Futuros:**
   * Quando o tesoureiro lançar uma nova parcela (individual ou em lote) para um aluno que possui `saldo_credito > 0`, o sistema abate automaticamente o saldo disponível da nova parcela (quitando-a total ou parcialmente sem necessidade de novo comprovante, registrando a origem como `tipo_origem = 'saldo_credito'`).
