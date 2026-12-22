"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  Wallet,
} from "lucide-react";
import { aprovarPagamentoAction } from "@/features/aprovacoes/actions/aprovacoes-actions";
import { simularAprovacao } from "@/features/aprovacoes/utils/simular-aprovacao";
import {
  getDuplicidadeSeveridade,
  type AprovacaoResultado,
  type FilaAprovacaoItem,
} from "@/features/aprovacoes/types";
import {
  formatCurrencyBRL,
  formatDateBR,
  formatMesReferencia,
} from "@/features/parcelas/validations/parcela";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface AprovarPagamentoDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: FilaAprovacaoItem | null;
  onApproved: (resultado: AprovacaoResultado, item: FilaAprovacaoItem) => void;
}

export function AprovarPagamentoDialog({
  open,
  onOpenChange,
  item,
  onApproved,
}: AprovarPagamentoDialogProps) {
  const [confirmadoHashCritico, setConfirmadoHashCritico] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (open) {
      setConfirmadoHashCritico(false);
      setErro(null);
    }
  }, [open, item?.id]);

  const simulacao = useMemo(() => {
    if (!item) return null;
    return simularAprovacao(item);
  }, [item]);

  if (!item || !simulacao) {
    return null;
  }

  const isCritico = getDuplicidadeSeveridade(item.duplicados) === "critico";
  const canConfirm = !isPending && (!isCritico || confirmadoHashCritico);

  const handleConfirm = () => {
    if (!canConfirm) return;
    setErro(null);

    startTransition(async () => {
      const res = await aprovarPagamentoAction({
        pagamentoId: item.id,
        confirmadoHashCritico: isCritico ? confirmadoHashCritico : true,
      });

      if (!res.success || !res.data) {
        setErro(res.error ?? "Erro inesperado ao aprovar pagamento.");
        return;
      }

      onApproved(res.data, item);
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (isPending) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-700" />
            Confirmar aprovação de pagamento
          </DialogTitle>
          <DialogDescription>
            O valor aprovado será exatamente o informado pelo aluno, seguindo as
            regras de abatimento, cascata e saldo.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Resumo do envio */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
            <div>
              <p className="text-xs font-medium text-slate-500">Aluno</p>
              <p className="text-sm font-semibold text-slate-900">
                {item.aluno.nome_completo}
              </p>
              <p className="text-xs text-slate-500">
                Pago em {formatDateBR(item.data_pagamento)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs font-medium text-slate-500">
                Valor a aprovar
              </p>
              <p className="text-xl font-bold text-emerald-700">
                {formatCurrencyBRL(item.valor_informado)}
              </p>
            </div>
          </div>

          {/* Prévia da simulação financeira */}
          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold uppercase tracking-wide text-slate-600">
                Prévia do impacto financeiro
              </span>
              <Badge variant="outline" className="text-[10px]">
                Simulação
              </Badge>
            </div>

            {simulacao.saldo_negativo_quitado > 0 && (
              <div className="rounded-lg border border-red-200 bg-red-50/70 p-2.5 text-red-900">
                <p className="font-medium">
                  1. Abatimento de saldo negativo anterior:{" "}
                  <strong>
                    {formatCurrencyBRL(simulacao.saldo_negativo_quitado)}
                  </strong>
                </p>
                {simulacao.consumido_integralmente_por_saldo_negativo && (
                  <p className="mt-0.5 text-[11px] text-red-700">
                    Todo o valor será usado para cobrir o saldo negativo — não
                    consumirá tentativa na parcela alvo.
                  </p>
                )}
              </div>
            )}

            {simulacao.alocacoes.length > 0 && (
              <div className="space-y-1.5">
                <p className="font-medium text-slate-700">
                  {simulacao.saldo_negativo_quitado > 0 ? "2. " : ""}
                  Parcelas que serão abatidas:
                </p>
                <ul className="space-y-1.5">
                  {simulacao.alocacoes.map((aloc) => (
                    <li
                      key={aloc.parcela_id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-800">
                          {aloc.descricao}{" "}
                          <span className="text-slate-500">
                            ({formatMesReferencia(aloc.mes_referencia)})
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {aloc.is_parcela_alvo
                            ? "Parcela alvo"
                            : "Cascata cronológica"}{" "}
                          • {aloc.tentativa_numero}ª de 3 alocações
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-slate-900">
                          {formatCurrencyBRL(aloc.valor_alocado)}
                        </span>
                        <Badge
                          variant={aloc.quitou ? "success" : "warning"}
                          className="text-[10px]"
                        >
                          {aloc.quitou ? "Quita" : "Parcial"}
                        </Badge>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {simulacao.saldo_negativo_gerado > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-amber-900">
                <p className="font-medium">
                  Regra do 3º pagamento menor que o restante:
                </p>
                <p className="mt-0.5 text-[11px]">
                  A parcela alvo será encerrada como <strong>Paga</strong> e a
                  diferença de{" "}
                  <strong>
                    {formatCurrencyBRL(simulacao.saldo_negativo_gerado)}
                  </strong>{" "}
                  será lançada como saldo negativo do aluno.
                </p>
              </div>
            )}

            {simulacao.cascata_interrompida_por_limite &&
              simulacao.parcela_interrupcao && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-amber-900">
                  <p className="font-medium">Cascata interrompida:</p>
                  <p className="mt-0.5 text-[11px]">
                    A parcela{" "}
                    <strong>
                      {simulacao.parcela_interrupcao.descricao} (
                      {formatMesReferencia(
                        simulacao.parcela_interrupcao.mes_referencia
                      )}
                      )
                    </strong>{" "}
                    já possui 2 alocações e o excedente não é suficiente para
                    quitá-la. A sobra irá para crédito.
                  </p>
                </div>
              )}

            {simulacao.saldo_gerado > 0 && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-emerald-900">
                <p className="font-medium">
                  Crédito gerado para o aluno:{" "}
                  <strong>{formatCurrencyBRL(simulacao.saldo_gerado)}</strong>
                </p>
                <p className="mt-0.5 text-[11px] text-emerald-800">
                  Será abatido automaticamente nas próximas parcelas lançadas.
                </p>
              </div>
            )}

            {/* Evolução do saldo */}
            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <span className="flex items-center gap-1.5 font-medium text-slate-600">
                <Wallet className="h-3.5 w-3.5" />
                Saldo do aluno
              </span>
              <span className="flex items-center gap-1.5 font-semibold">
                <span
                  className={cn(
                    simulacao.saldo_anterior < 0
                      ? "text-red-700"
                      : simulacao.saldo_anterior > 0
                        ? "text-emerald-700"
                        : "text-slate-700"
                  )}
                >
                  {formatCurrencyBRL(simulacao.saldo_anterior)}
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                <span
                  className={cn(
                    simulacao.saldo_final_estimado < 0
                      ? "text-red-700"
                      : simulacao.saldo_final_estimado > 0
                        ? "text-emerald-700"
                        : "text-slate-800"
                  )}
                >
                  {formatCurrencyBRL(simulacao.saldo_final_estimado)}
                </span>
              </span>
            </div>

            <p className="text-[11px] text-slate-500">
              O cálculo definitivo é executado atomicamente pelo motor
              financeiro no banco de dados.
            </p>
          </div>

          {/* Trava obrigatória para hash crítico */}
          {isCritico && (
            <div className="space-y-2.5 rounded-xl border border-red-300 bg-red-50 p-3.5 text-xs text-red-900">
              <div className="flex items-start gap-2">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <div>
                  <p className="font-semibold">
                    Atenção: comprovante com hash SHA-256 duplicado
                  </p>
                  <p className="mt-0.5 text-red-800">
                    Este mesmo arquivo já aparece em outro envio aprovado ou em
                    análise. Confirme apenas se tiver certeza de que não é uma
                    tentativa de reuso indevido.
                  </p>
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-red-200 bg-white/80 p-2.5 text-xs font-medium text-red-950">
                <input
                  type="checkbox"
                  checked={confirmadoHashCritico}
                  onChange={(e) => setConfirmadoHashCritico(e.target.checked)}
                  disabled={isPending}
                  className="mt-0.5 h-4 w-4 rounded border-red-300 text-emerald-700 focus:ring-emerald-600"
                />
                <span>
                  Confirmo que conferi o comprovante e estou ciente de que este
                  arquivo já consta em outro envio aprovado ou em análise.
                </span>
              </label>
            </div>
          )}

          {erro && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{erro}</span>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={handleConfirm}
            disabled={!canConfirm}
            className="bg-emerald-700 text-white hover:bg-emerald-800"
          >
            {isPending ? (
              <>
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                Aprovando...
              </>
            ) : (
              <>
                <CheckCircle2 className="mr-1.5 h-4 w-4" />
                Confirmar aprovação
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
