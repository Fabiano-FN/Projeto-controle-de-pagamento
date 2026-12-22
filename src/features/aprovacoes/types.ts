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
  created_at: string;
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
  parcelas_pendentes_aluno: FilaAprovacaoParcela[];
  duplicados: DuplicadoHashOcorrencia[];
}

export interface AprovacaoAlocacaoResumo {
  parcela_id: string;
  mes_referencia: string;
  valor_alocado: number;
  quitou: boolean;
  saldo_negativo_gerado?: number;
}

export interface AprovacaoResultado {
  pagamento_id: string;
  saldo_negativo_quitado: number;
  alocacoes: AprovacaoAlocacaoResumo[];
  saldo_gerado: number;
  saldo_negativo_gerado: number;
}

export interface AprovacaoSimulacaoAlocacao {
  parcela_id: string;
  descricao: string;
  mes_referencia: string;
  valor_alocado: number;
  quitou: boolean;
  is_parcela_alvo: boolean;
  tentativa_numero: number;
  saldo_negativo_gerado?: number;
}

export interface AprovacaoSimulacao {
  valor_informado: number;
  saldo_anterior: number;
  saldo_negativo_quitado: number;
  alocacoes: AprovacaoSimulacaoAlocacao[];
  saldo_gerado: number;
  saldo_negativo_gerado: number;
  saldo_final_estimado: number;
  consumido_integralmente_por_saldo_negativo: boolean;
  cascata_interrompida_por_limite: boolean;
  parcela_interrupcao?: {
    id: string;
    descricao: string;
    mes_referencia: string;
  };
}
