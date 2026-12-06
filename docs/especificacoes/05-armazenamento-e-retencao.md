# 05. Regras de Armazenamento, Arquivos e Ciclo de Vida

> [← Voltar ao Índice de Especificações](./ESPECIFICACOES.md)

---

## 1. Formatos e Limites de Upload
* **Imagens (JPG, PNG, WebP):** Comprimidas no lado do cliente (navegador) antes do envio (meta: $\le 150\text{ KB}$ por imagem, resolução máx. 1600px, formato WebP).
* **Documentos (PDF):** Permitidos com trava rígida de tamanho máximo (ex: $\le 500\text{ KB}$).

## 2. Organização Lógica no Storage
* Caminho padrão no bucket privado `comprovantes`:
  `comprovantes/{ano}-{mes}/{usuario_id}/{pagamento_id}.{ext}`

## 3. Política de Retenção e Limpeza (Gatilho de 90%)
* Monitoramento do uso do bucket do Supabase Storage (limite Free Tier = 1 GB).
* Caso o armazenamento atinja $\ge 90\%$ ($\sim 900\text{ MB}$), o sistema alerta o Tesoureiro para:
  1. Baixar um pacote `.zip` de backup local dos comprovantes antigos.
  2. Executar a rotina de expurgo que remove do Storage os arquivos de comprovantes com idade entre **6 e 12 meses** (mantendo os metadados financeiros e de auditoria intactos no banco SQL, marcando `arquivo_excluido = true`).
