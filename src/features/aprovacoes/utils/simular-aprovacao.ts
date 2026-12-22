import type {
  AprovacaoSimulacao,
  AprovacaoSimulacaoAlocacao,
  FilaAprovacaoItem,
  FilaAprovacaoParcela,
} from "@/features/aprovacoes/types";

function toCents(value: number): number {
  return Math.round(Number(value || 0) * 100);
}

function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

function sortParcelasParaAprovacao(
  parcelas: FilaAprovacaoParcela[],
  parcelaAlvoId: string | null
): FilaAprovacaoParcela[] {
  return [...parcelas].sort((a, b) => {
    const aAlvo = parcelaAlvoId !== null && a.id === parcelaAlvoId ? 1 : 0;
    const bAlvo = parcelaAlvoId !== null && b.id === parcelaAlvoId ? 1 : 0;
    if (aAlvo !== bAlvo) return bAlvo - aAlvo;

    const vencCmp = a.data_vencimento.localeCompare(b.data_vencimento);
    if (vencCmp !== 0) return vencCmp;

    return a.created_at.localeCompare(b.created_at);
  });
}

/**
 * Simula no front-end a mesma ordem de abatimento da RPC `public.aprovar_pagamento`
 * (usando inteiros em centavos para evitar imprecisão de ponto flutuante).
 * A fonte da verdade definitiva continua sendo a transação SQL no Supabase.
 */
export function simularAprovacao(item: FilaAprovacaoItem): AprovacaoSimulacao {
  const valorInformadoCents = toCents(item.valor_informado);
  const saldoAnteriorCents = toCents(item.aluno.saldo_credito);

  let restanteCents = valorInformadoCents;
  let saldoFinalCents = saldoAnteriorCents;
  let saldoNegativoQuitadoCents = 0;
  let saldoGeradoCents = 0;
  let saldoNegativoGeradoCents = 0;
  let cascataInterrompida = false;
  let parcelaInterrupcao: AprovacaoSimulacao["parcela_interrupcao"] = undefined;

  // 0º: Se o aluno possui saldo negativo anterior, abate primeiro essa pendência
  if (saldoAnteriorCents < 0 && restanteCents > 0) {
    saldoNegativoQuitadoCents = Math.min(
      restanteCents,
      Math.abs(saldoAnteriorCents)
    );
    saldoFinalCents += saldoNegativoQuitadoCents;
    restanteCents -= saldoNegativoQuitadoCents;
  }

  const consumidoIntegralmentePorSaldoNegativo =
    saldoNegativoQuitadoCents > 0 && restanteCents === 0;

  const parcelaAlvoId = item.parcela_alvo?.id ?? null;
  const parcelasOrdenadas = sortParcelasParaAprovacao(
    item.parcelas_pendentes_aluno,
    parcelaAlvoId
  );

  const alocacoes: AprovacaoSimulacaoAlocacao[] = [];

  for (const parcela of parcelasOrdenadas) {
    if (restanteCents <= 0) break;

    const pendenteCents = toCents(parcela.valor_pendente);
    if (pendenteCents <= 0 || parcela.qtd_alocacoes >= 3) {
      continue;
    }

    const isParcelaAlvo = parcelaAlvoId !== null && parcela.id === parcelaAlvoId;

    // 3º pagamento menor que o valor pendente
    if (parcela.qtd_alocacoes === 2 && restanteCents < pendenteCents) {
      if (isParcelaAlvo) {
        const faltanteCents = pendenteCents - restanteCents;
        alocacoes.push({
          parcela_id: parcela.id,
          descricao: parcela.descricao,
          mes_referencia: parcela.mes_referencia,
          valor_alocado: fromCents(restanteCents),
          quitou: true,
          is_parcela_alvo: true,
          tentativa_numero: 3,
          saldo_negativo_gerado: fromCents(faltanteCents),
        });

        saldoNegativoGeradoCents = faltanteCents;
        saldoFinalCents -= faltanteCents;
        restanteCents = 0;
        break;
      } else {
        // Na cascata para parcela futura: interrompe e o restante vira crédito
        cascataInterrompida = true;
        parcelaInterrupcao = {
          id: parcela.id,
          descricao: parcela.descricao,
          mes_referencia: parcela.mes_referencia,
        };
        break;
      }
    }

    const valorAlocCents = Math.min(restanteCents, pendenteCents);
    restanteCents -= valorAlocCents;

    alocacoes.push({
      parcela_id: parcela.id,
      descricao: parcela.descricao,
      mes_referencia: parcela.mes_referencia,
      valor_alocado: fromCents(valorAlocCents),
      quitou: valorAlocCents === pendenteCents,
      is_parcela_alvo: isParcelaAlvo,
      tentativa_numero: parcela.qtd_alocacoes + 1,
    });
  }

  // Sobra vira saldo positivo
  if (restanteCents > 0) {
    saldoGeradoCents = restanteCents;
    saldoFinalCents += saldoGeradoCents;
  }

  return {
    valor_informado: fromCents(valorInformadoCents),
    saldo_anterior: fromCents(saldoAnteriorCents),
    saldo_negativo_quitado: fromCents(saldoNegativoQuitadoCents),
    alocacoes,
    saldo_gerado: fromCents(saldoGeradoCents),
    saldo_negativo_gerado: fromCents(saldoNegativoGeradoCents),
    saldo_final_estimado: fromCents(saldoFinalCents),
    consumido_integralmente_por_saldo_negativo:
      consumidoIntegralmentePorSaldoNegativo,
    cascata_interrompida_por_limite: cascataInterrompida,
    parcela_interrupcao: parcelaInterrupcao,
  };
}
