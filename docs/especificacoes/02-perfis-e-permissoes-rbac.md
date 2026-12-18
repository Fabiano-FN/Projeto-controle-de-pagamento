# 02. Perfis de Usuário e Permissões (RBAC)

> [← Voltar ao Índice de Especificações](./ESPECIFICACOES.md)

---

## 1. Tesoureiro (Administrador)
* Navega pelo Painel da Tesouraria através de uma barra de navegação superior com sub-rotas dedicadas (`/admin`, `/admin/alunos`, `/admin/parcelas` e `/admin/configuracoes`).
* Cadastra novos alunos **individualmente** (gerando credenciais provisórias amigáveis no formato `Med@YYYY#X9z` sem exigir confirmação prévia de e-mail, exibindo na tela no momento da criação o card com botão **"Copiar credenciais para WhatsApp"** contendo a URL do site, e-mail e senha provisória).
* Pode **editar os dados cadastrais** básicos de um aluno (`nome_completo`, `cpf`, `matricula_ou_turma`) e **ativar/desativar** seu perfil (`ativo = true/false`), registrando todas as alterações em `logs_auditoria`.
* Possui o botão **"Resetar Senha Provisória"** em 1 clique caso o aluno esqueça a senha (ou caso o tesoureiro precise reenviar o acesso), gerando uma nova senha temporária exibida na hora com botão de copiar para WhatsApp + URL do site e voltando `precisa_trocar_senha = true` (nenhuma senha fica armazenada em texto no banco).
* Lança cobranças/parcelas individuais ou **em lote** (através de tela com lista de alunos ativos, filtro por turma, botão *"Selecionar Todos"* e checkboxes individuais para incluir/desmarcar alunos específicos no lote).
  * Permite múltiplas cobranças no mesmo mês de referência para um mesmo aluno (ex: Mensalidade + Taxa Extra), bloqueando automaticamente apenas **duplicatas exatas** (`aluno_id` + `mes_referencia` + `descricao`, case-insensitive) e informando no resumo quantas parcelas foram criadas e quantas foram ignoradas por já existirem.
  * Pode **editar** (Descrição, Valor, Data de Vencimento) ou **excluir** parcelas que ainda **não possuem movimentação** (`valor_pago_acumulado = 0` e sem pagamento `aguardando`), tanto individualmente quanto em **seleção múltipla** (por mês, aluno ou turma) ou por **escopo de lote/carnê** (excluir o carnê inteiro ou a partir de um mês de corte), preservando automaticamente parcelas já pagas/em análise e registrando todas as operações em `logs_auditoria`.
  * **Cobranças Recorrentes (Opção 1C — 100% Gratuito):**
    * **Lançamento em Carnê (por período):** Pode repetir um lançamento em lote por `X` meses consecutivos (ex.: 6 ou 12 meses) de uma só vez.
    * **Regra Automática Mensal:** Pode criar, pausar ou encerrar regras de cobrança recorrente (com período definido ou contínuas) que geram automaticamente as parcelas mensais para todos os alunos ativos (ou turma específica) via `pg_cron` no Supabase.
* Visualiza o painel geral (Dashboard) com filtros por mês, aluno e status (`Pendente`, `Atrasado`, `Em Análise`, `Pago`).
* Aprova ou recusa pagamentos enviados pelos alunos (gerando registro de auditoria automático). **O tesoureiro não altera o valor ao aprovar; caso o valor do comprovante seja diferente do digitado pelo aluno, o tesoureiro recusa o envio e pode atualizar o valor informado (somente na recusa).**
* Exclui comprovantes rejeitados quando necessário.
* Visualiza e baixa comprovantes organizados por aluno e por mês.
* Extrai relatórios de inadimplência (quem deve, qual mês, valor pendente).
* Executa backup local de comprovantes e aciona limpeza de arquivos antigos.

---

## 2. Aluno (Membro Comum)
* No primeiro login (ou após um reset pelo tesoureiro), é **obrigado a redefinir a senha temporária** em `/primeiro-acesso`, respeitando a regra de complexidade forte: **mínimo de 8 caracteres, contendo pelo menos 1 letra maiúscula, 1 letra minúscula, 1 número e 1 símbolo especial** (mais confirmação de senha idêntica).
* Pode recuperar sua senha de forma autônoma na tela de login clicando em **"Esqueci minha senha"** (recebendo link de redefinição por e-mail do Supabase) ou solicitando uma nova senha provisória ao Tesoureiro.
* Visualiza **exclusivamente** suas próprias parcelas (em interface Mobile-First com filtro padrão em **"Em Aberto"** e troca rápida para *"Todas"* ou *"Pagas"*), seu histórico de pagamentos, seus comprovantes anexados e seu **saldo de crédito** atual.
* Gera o **QR Code PIX Estático e o código "Pix Copia e Cola"** direto pelo aplicativo (com o valor exato da parcela ou do pagamento parcial desejado, apontando para a chave PIX oficial da Atlética).
* Envia comprovantes de pagamento manualmente após realizar o PIX (PDF com tamanho limite ou Imagem comprimida automaticamente no navegador antes do upload).
