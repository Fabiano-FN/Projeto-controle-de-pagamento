export type StatusValidacao = "aguardando" | "aprovado" | "recusado";

export type DuplicidadeSeveridade = "nenhuma" | "reenvio_recusado" | "critico";

export interface DuplicadoHashOcorrencia {
  id: string;
  aluno_id: string;
  aluno_nome: string;
  valor_informado: number;
  data_pagamento: string;
  status_validacao: StatusValidacao;
  created_at: string;
}

export function getDuplicidadeSeveridade(
  duplicados: DuplicadoHashOcorrencia[]
): DuplicidadeSeveridade {
  if (duplicados.length === 0) return "nenhuma";
  const temCritico = duplicados.some(
    (d) =>
      d.status_validacao === "aprovado" || d.status_validacao === "aguardando"
  );
  return temCritico ? "critico" : "reenvio_recusado";
}

export interface FilaAprovacaoAluno {
  id: string;
  nome_completo: string;
  email: string;
  matricula_ou_turma: string | null;
  saldo_credito: number;
}

export interface FilaAprovacaoParcela {
  id: string;
  descricao: string;
  mes_referencia: string;
  valor_original: number;
  valor_pago_acumulado: number;
  valor_pendente: number;
  data_vencimento: string;
  situacao: "pendente" | "atrasado" | "pago";
  qtd_alocacoes: number;
}

export interface FilaAprovacaoItem {
  id: string;
  valor_informado: number;
  data_pagamento: string;
  created_at: string;
  comprovante_path: string | null;
  comprovante_mime_type: string | null;
  comprovante_tamanho_bytes: number;
  comprovante_hash: string | null;
  arquivo_excluido: boolean;
  aluno: FilaAprovacaoAluno;
  parcela_alvo: FilaAprovacaoParcela | null;
  duplicados: DuplicadoHashOcorrencia[];
}
