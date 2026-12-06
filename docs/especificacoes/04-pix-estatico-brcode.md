# 04. Geração de PIX Estático (Padrão BR Code)

> [← Voltar ao Índice de Especificações](./ESPECIFICACOES.md)

---

## Regras do PIX Estático (100% Gratuito)
* O sistema não utiliza API paga de gateway bancário: ele gera localmente o payload **EMV® BR Code (PIX Estático)** a partir da chave PIX configurada pela Atlética em `configuracoes_atletica`.
* Ao selecionar uma parcela e informar o valor a pagar (total ou parcial), o aplicativo exibe instantaneamente:
  1. **Imagem do QR Code PIX** pronta para leitura pela câmera do app bancário.
  2. **Botão "Copiar Código PIX (Copia e Cola)"** e **Botão "Copiar Chave PIX da Atlética"**.
  3. **Identificador (`txid`):** Gerado com até 25 caracteres alfanuméricos identificando o mês/parcela (ex: `ATLETICA202610`).
* Após realizar o pagamento no aplicativo do banco, o aluno anexa manualmente o comprovante na mesma tela para entrar na fila de aprovação do tesoureiro.
