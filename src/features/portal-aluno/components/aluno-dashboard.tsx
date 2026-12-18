"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Info,
  QrCode,
  Receipt,
  Wallet,
} from "lucide-react";
import {
  formatCurrencyBRL,
  formatDateBR,
  formatMesReferencia,
} from "@/features/parcelas/validations/parcela";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  PagarParcelaDialog,
  type PixAtleticaConfig,
} from "@/features/portal-aluno/components/pagar-parcela-dialog";

export interface AlunoParcelaItem {
  id: string;
  descricao: string;
  mes_referencia: string;
  valor_original: number;
  valor_pago_acumulado: number;
  valor_pendente: number;
  valor_transferido_saldo_negativo: number;
  data_vencimento: string;
  status: "pendente" | "pago";
  situacao: "pendente" | "atrasado" | "pago";
  qtd_alocacoes: number;
  tem_pagamento_em_analise: boolean;
}

export interface PagamentoAguardandoInfo {
  id: string;
  valor_informado: number;
  data_pagamento: string;
  parcela_alvo_inicial_id: string | null;
  created_at: string;
}

interface AlunoDashboardProps {
  alunoId: string;
  nomeCompleto: string;
  saldoCredito: number;
  parcelas: AlunoParcelaItem[];
  pagamentoEmAnalise: PagamentoAguardandoInfo | null;
  pixConfig: PixAtleticaConfig;
}

type FiltroStatus = "abertas" | "todas" | "pagas";

export function AlunoDashboard({
  alunoId,
  nomeCompleto,
  saldoCredito,
  parcelas,
  pagamentoEmAnalise,
  pixConfig,
}: AlunoDashboardProps) {
  // Padrão aprovado: abre filtrado em "Em Aberto" (atrasadas + pendentes)
  const [filtro, setFiltro] = useState<FiltroStatus>("abertas");
  const [parcelaSelecionada, setParcelaSelecionada] =
    useState<AlunoParcelaItem | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const stats = useMemo(() => {
    const abertas = parcelas.filter((p) => p.situacao !== "pago");
    const atrasadas = parcelas.filter((p) => p.situacao === "atrasado");
    const pagas = parcelas.filter((p) => p.situacao === "pago");

    const totalPendente = abertas.reduce(
      (acc, p) => acc + Number(p.valor_pendente),
      0
    );
    const totalAtrasado = atrasadas.reduce(
      (acc, p) => acc + Number(p.valor_pendente),
      0
    );

    return {
      qtdAbertas: abertas.length,
      qtdAtrasadas: atrasadas.length,
      qtdPagas: pagas.length,
      totalPendente,
      totalAtrasado,
    };
  }, [parcelas]);

  const parcelasVisiveis = useMemo(() => {
    const filtradas = parcelas.filter((p) => {
      if (filtro === "abertas") return p.situacao !== "pago";
      if (filtro === "pagas") return p.situacao === "pago";
      return true;
    });

    // Ordenação pensada para ação do aluno:
    // - Em Aberto / Todas: atrasadas primeiro, depois pendentes por vencimento mais próximo, depois pagas recentes
    // - Pagas: mais recentes primeiro
    return [...filtradas].sort((a, b) => {
      if (filtro === "pagas") {
        return b.data_vencimento.localeCompare(a.data_vencimento);
      }

      const peso = (s: AlunoParcelaItem["situacao"]) =>
        s === "atrasado" ? 0 : s === "pendente" ? 1 : 2;
      const diffPeso = peso(a.situacao) - peso(b.situacao);
      if (diffPeso !== 0) return diffPeso;

      if (a.situacao === "pago") {
        return b.data_vencimento.localeCompare(a.data_vencimento);
      }
      return a.data_vencimento.localeCompare(b.data_vencimento);
    });
  }, [parcelas, filtro]);

  const primeiroNome = nomeCompleto.trim().split(" ")[0] || "Aluno";

  return (
    <div className="space-y-5">
      {/* Saudação simples */}
      <div>
        <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
          Olá, {primeiroNome}
        </h2>
        <p className="text-sm text-slate-500">
          Acompanhe suas mensalidades, saldo e comprovantes na Atlética.
        </p>
      </div>

      {/* Banner de sucesso após envio de comprovante */}
      {successMessage && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 shadow-sm">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <span>{successMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            className="text-xs underline shrink-0"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Banner de Comprovante em Análise (Trava de 1 pagamento por vez) */}
      {pagamentoEmAnalise && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 shadow-sm">
          <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div className="space-y-1">
            <p className="font-semibold">
              Comprovante em análise pela Tesouraria
            </p>
            <p className="text-xs leading-relaxed text-amber-800">
              Você enviou um pagamento de{" "}
              <strong>
                {formatCurrencyBRL(pagamentoEmAnalise.valor_informado)}
              </strong>{" "}
              (data do PIX: {formatDateBR(pagamentoEmAnalise.data_pagamento)}).
              Enquanto a Tesouraria não aprovar ou recusar este envio, novos
              comprovantes ficam temporariamente pausados.
            </p>
          </div>
        </div>
      )}

      {/* Alerta de Parcelas Atrasadas */}
      {stats.qtdAtrasadas > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 shadow-sm">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          <div className="space-y-0.5">
            <p className="font-semibold">
              Você possui {stats.qtdAtrasadas}{" "}
              {stats.qtdAtrasadas === 1
                ? "parcela atrasada"
                : "parcelas atrasadas"}
            </p>
            <p className="text-xs text-red-800">
              Valor vencido em aberto:{" "}
              <strong>{formatCurrencyBRL(stats.totalAtrasado)}</strong>.
              Regularize via PIX quando puder para evitar acúmulo.
            </p>
          </div>
        </div>
      )}

      {/* Cards de Resumo (Mobile-First: empilhados no celular, 2 colunas no tablet/desktop) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription>Meu Saldo na Atlética</CardDescription>
              <Wallet
                className={`h-4 w-4 ${
                  saldoCredito < 0
                    ? "text-red-600"
                    : saldoCredito > 0
                    ? "text-emerald-700"
                    : "text-slate-400"
                }`}
              />
            </div>
            <CardTitle
              className={`text-2xl font-bold ${
                saldoCredito < 0
                  ? "text-red-600"
                  : saldoCredito > 0
                  ? "text-emerald-700"
                  : "text-slate-800"
              }`}
            >
              {formatCurrencyBRL(saldoCredito)}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-slate-500">
            {saldoCredito > 0 ? (
              <span>
                Crédito positivo: será abatido automaticamente na próxima
                parcela lançada.
              </span>
            ) : saldoCredito < 0 ? (
              <span className="text-red-700">
                Saldo negativo pendente de parcela encerrada: será quitado
                primeiro no seu próximo pagamento aprovado.
              </span>
            ) : (
              <span>Sem créditos extras ou saldo pendente anterior.</span>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription>Total em Aberto (Parcelas)</CardDescription>
              <Receipt
                className={`h-4 w-4 ${
                  stats.totalPendente > 0
                    ? "text-amber-600"
                    : "text-emerald-600"
                }`}
              />
            </div>
            <CardTitle className="text-2xl font-bold text-slate-900">
              {formatCurrencyBRL(stats.totalPendente)}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-slate-500">
            {stats.qtdAbertas === 0 ? (
              <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Tudo em dia! Nenhuma parcela pendente.
              </span>
            ) : (
              <span>
                {stats.qtdAbertas}{" "}
                {stats.qtdAbertas === 1
                  ? "parcela em aberto"
                  : "parcelas em aberto"}
                {stats.qtdAtrasadas > 0
                  ? ` (${stats.qtdAtrasadas} atrasada${
                      stats.qtdAtrasadas === 1 ? "" : "s"
                    })`
                  : " no prazo"}
                .
              </span>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Filtros Rápidos em Pílulas (Mobile-First) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setFiltro("abertas")}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            filtro === "abertas"
              ? "bg-emerald-700 text-white shadow-sm"
              : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
          }`}
        >
          Em Aberto
          <span
            className={`rounded-full px-1.5 py-0.5 text-[11px] ${
              filtro === "abertas"
                ? "bg-emerald-800/80 text-white"
                : "bg-slate-100 text-slate-600"
            }`}
          >
            {stats.qtdAbertas}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setFiltro("todas")}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            filtro === "todas"
              ? "bg-emerald-700 text-white shadow-sm"
              : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
          }`}
        >
          Todas
          <span
            className={`rounded-full px-1.5 py-0.5 text-[11px] ${
              filtro === "todas"
                ? "bg-emerald-800/80 text-white"
                : "bg-slate-100 text-slate-600"
            }`}
          >
            {parcelas.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setFiltro("pagas")}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            filtro === "pagas"
              ? "bg-emerald-700 text-white shadow-sm"
              : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
          }`}
        >
          Pagas
          <span
            className={`rounded-full px-1.5 py-0.5 text-[11px] ${
              filtro === "pagas"
                ? "bg-emerald-800/80 text-white"
                : "bg-slate-100 text-slate-600"
            }`}
          >
            {stats.qtdPagas}
          </span>
        </button>
      </div>

      {/* Lista de Parcelas em Cards Mobile-First */}
      {parcelasVisiveis.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <CheckCircle2 className="mx-auto mb-2 h-10 w-10 text-emerald-600/70" />
            <p className="text-sm font-medium text-slate-800">
              {filtro === "abertas"
                ? "Você não tem parcelas em aberto no momento!"
                : filtro === "pagas"
                ? "Nenhuma parcela paga ainda."
                : "Nenhuma cobrança lançada para sua conta ainda."}
            </p>
            {filtro === "abertas" && stats.qtdPagas > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => setFiltro("pagas")}
              >
                Ver {stats.qtdPagas} parcela{stats.qtdPagas === 1 ? "" : "s"}{" "}
                paga{stats.qtdPagas === 1 ? "" : "s"}
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {parcelasVisiveis.map((parcela) => {
            const percentualPago =
              parcela.valor_original > 0
                ? Math.min(
                    100,
                    Math.round(
                      (parcela.valor_pago_acumulado / parcela.valor_original) *
                        100
                    )
                  )
                : 0;
            const isAberta = parcela.situacao !== "pago";
            const ultimoPagamento =
              isAberta && parcela.qtd_alocacoes === 2;

            return (
              <Card
                key={parcela.id}
                className={
                  parcela.situacao === "atrasado"
                    ? "border-red-200"
                    : "border-slate-200"
                }
              >
                <CardContent className="p-4 sm:p-5 space-y-3.5">
                  {/* Topo do card: Título + Badges */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-semibold text-slate-900">
                        {parcela.descricao}
                      </h3>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span>
                          Ref.: {formatMesReferencia(parcela.mes_referencia)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          Venc.: {formatDateBR(parcela.data_vencimento)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {parcela.situacao === "pago" ? (
                        <Badge variant="success">Pago</Badge>
                      ) : parcela.situacao === "atrasado" ? (
                        <Badge variant="destructive">Atrasado</Badge>
                      ) : (
                        <Badge variant="warning">Pendente</Badge>
                      )}
                      {parcela.tem_pagamento_em_analise && (
                        <Badge variant="secondary">Em Análise</Badge>
                      )}
                    </div>
                  </div>

                  {/* Valores + Barra de Progresso */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600">
                        <span>
                          Total:{" "}
                          <strong className="text-slate-900">
                            {formatCurrencyBRL(parcela.valor_original)}
                          </strong>
                        </span>
                        <span>
                          Pago:{" "}
                          <strong className="text-emerald-700">
                            {formatCurrencyBRL(parcela.valor_pago_acumulado)}
                          </strong>
                        </span>
                      </div>

                      {isAberta && (
                        <span className="text-sm font-bold text-slate-900">
                          Restam {formatCurrencyBRL(parcela.valor_pendente)}
                        </span>
                      )}
                    </div>

                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all ${
                          parcela.situacao === "pago"
                            ? "bg-emerald-600"
                            : parcela.situacao === "atrasado"
                            ? "bg-red-500"
                            : "bg-amber-500"
                        }`}
                        style={{
                          width: `${
                            parcela.situacao === "pago" &&
                            parcela.valor_transferido_saldo_negativo === 0
                              ? 100
                              : percentualPago
                          }%`,
                        }}
                      />
                    </div>

                    {/* Contador de pagamentos parciais (1 a 3) */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span>
                        {parcela.qtd_alocacoes} de 3 pagamentos utilizados
                      </span>
                      {percentualPago > 0 && isAberta && (
                        <span>{percentualPago}% quitado</span>
                      )}
                    </div>
                  </div>

                  {/* Aviso de 3º pagamento (quando já usou 2 de 3) */}
                  {ultimoPagamento && (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/80 p-2.5 text-xs text-amber-900">
                      <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      <span>
                        Este será o <strong>3º e último pagamento</strong> desta
                        parcela. Caso o valor seja menor que{" "}
                        <strong>
                          {formatCurrencyBRL(parcela.valor_pendente)}
                        </strong>
                        , a diferença será lançada como saldo negativo.
                      </span>
                    </div>
                  )}

                  {/* Nota transparente se foi encerrada no 3º pagamento com saldo negativo */}
                  {parcela.situacao === "pago" &&
                    parcela.valor_transferido_saldo_negativo > 0 && (
                      <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-600">
                        <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                        <span>
                          Encerrada no 3º pagamento — diferença de{" "}
                          <strong>
                            {formatCurrencyBRL(
                              parcela.valor_transferido_saldo_negativo
                            )}
                          </strong>{" "}
                          transferida para o seu saldo negativo.
                        </span>
                      </div>
                    )}

                  {/* Botão de Ação: PIX Estático + Upload de Comprovante (Etapa 3.2) */}
                  {isAberta && (
                    <div className="pt-1">
                      <Button
                        type="button"
                        className="w-full sm:w-auto"
                        disabled={Boolean(pagamentoEmAnalise)}
                        onClick={() => setParcelaSelecionada(parcela)}
                        title={
                          pagamentoEmAnalise
                            ? "Aguarde a avaliação do seu comprovante atual"
                            : "Gerar QR Code PIX e enviar comprovante"
                        }
                      >
                        <QrCode className="h-4 w-4" />
                        {pagamentoEmAnalise
                          ? "Aguardando Análise do Comprovante Atual"
                          : "Pagar com PIX / Enviar Comprovante"}
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal de PIX Estático + Envio de Comprovante */}
      <PagarParcelaDialog
        parcela={parcelaSelecionada}
        alunoId={alunoId}
        saldoCredito={saldoCredito}
        pixConfig={pixConfig}
        onClose={() => setParcelaSelecionada(null)}
        onSuccess={(msg) => setSuccessMessage(msg)}
      />
    </div>
  );
}
