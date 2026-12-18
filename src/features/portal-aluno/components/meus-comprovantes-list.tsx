"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Archive,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  FileText,
  Image as ImageIcon,
  Layers,
  XCircle,
} from "lucide-react";
import {
  formatCurrencyBRL,
  formatDateBR,
  formatMesReferencia,
} from "@/features/parcelas/validations/parcela";
import { formatFileSize } from "@/features/portal-aluno/utils/file-processor";
import { ComprovanteViewerDialog } from "@/features/portal-aluno/components/comprovante-viewer-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface ComprovanteParcelaRef {
  id: string;
  descricao: string;
  mes_referencia: string;
}

export interface ComprovanteAlocacaoItem {
  id: string;
  valor_alocado: number;
  parcela: ComprovanteParcelaRef | null;
}

export interface MeuComprovanteItem {
  id: string;
  valor_informado: number;
  data_pagamento: string;
  comprovante_path: string;
  comprovante_mime_type: string;
  comprovante_tamanho_bytes: number;
  arquivo_excluido: boolean;
  status_validacao: "aguardando" | "aprovado" | "recusado";
  motivo_recusa: string | null;
  data_avaliacao: string | null;
  created_at: string;
  parcela_alvo: ComprovanteParcelaRef | null;
  alocacoes: ComprovanteAlocacaoItem[];
}

interface MeusComprovantesListProps {
  comprovantes: MeuComprovanteItem[];
}

type FiltroStatus = "todos" | "aguardando" | "aprovado" | "recusado";

const brtDateTimeFormatter = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
  timeStyle: "short",
});

function formatDateTimeBRT(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return brtDateTimeFormatter.format(date);
}

export function MeusComprovantesList({
  comprovantes,
}: MeusComprovantesListProps) {
  const [filtro, setFiltro] = useState<FiltroStatus>("todos");
  const [comprovanteSelecionado, setComprovanteSelecionado] =
    useState<MeuComprovanteItem | null>(null);

  const contadores = useMemo(() => {
    let aguardando = 0;
    let aprovado = 0;
    let recusado = 0;

    for (const item of comprovantes) {
      if (item.status_validacao === "aguardando") aguardando += 1;
      else if (item.status_validacao === "aprovado") aprovado += 1;
      else if (item.status_validacao === "recusado") recusado += 1;
    }

    return {
      todos: comprovantes.length,
      aguardando,
      aprovado,
      recusado,
    };
  }, [comprovantes]);

  const comprovantesFiltrados = useMemo(() => {
    if (filtro === "todos") return comprovantes;
    return comprovantes.filter((c) => c.status_validacao === filtro);
  }, [comprovantes, filtro]);

  const filterOptions: { key: FiltroStatus; label: string; count: number }[] = [
    { key: "todos", label: "Todos", count: contadores.todos },
    { key: "aguardando", label: "Em análise", count: contadores.aguardando },
    { key: "aprovado", label: "Aprovados", count: contadores.aprovado },
    { key: "recusado", label: "Recusados", count: contadores.recusado },
  ];

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
          Meus Comprovantes
        </h1>
        <p className="text-sm text-slate-600">
          Acompanhe o histórico dos comprovantes enviados, o resultado da
          avaliação da tesouraria e em quais mensalidades o valor foi abatido.
        </p>
      </div>

      {/* Filtros rápidos com contadores */}
      <div className="flex flex-wrap gap-2">
        {filterOptions.map((opt) => {
          const active = filtro === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => setFiltro(opt.key)}
              className={cn(
                "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors sm:text-sm",
                active
                  ? "border-emerald-700 bg-emerald-700 text-white shadow-sm"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              )}
            >
              <span>{opt.label}</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[11px] font-semibold",
                  active
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 text-slate-600"
                )}
              >
                {opt.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Estado vazio geral */}
      {comprovantes.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
              <FileCheck2 className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <p className="text-base font-semibold text-slate-900">
                Você ainda não enviou nenhum comprovante
              </p>
              <p className="text-sm text-slate-500">
                Quando você pagar uma parcela via PIX e anexar o comprovante,
                ele aparecerá aqui para acompanhamento.
              </p>
            </div>
            <Button asChild className="mt-2 bg-emerald-700 hover:bg-emerald-800">
              <Link href="/aluno">Ir para Minhas Parcelas</Link>
            </Button>
          </CardContent>
        </Card>
      ) : comprovantesFiltrados.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <p className="text-sm font-medium text-slate-700">
              Nenhum comprovante encontrado com este filtro.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setFiltro("todos")}
            >
              Ver todos os comprovantes
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {comprovantesFiltrados.map((item) => {
            const isPdf = item.comprovante_mime_type === "application/pdf";
            const somaAlocada = item.alocacoes.reduce(
              (acc, a) => acc + Number(a.valor_alocado ?? 0),
              0
            );
            const diferencaSaldo =
              Number(item.valor_informado) - Number(somaAlocada);

            return (
              <Card key={item.id} className="overflow-hidden">
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="text-lg font-bold text-slate-900">
                          {formatCurrencyBRL(item.valor_informado)}
                        </CardTitle>

                        {item.status_validacao === "aguardando" && (
                          <Badge variant="warning" className="gap-1">
                            <Clock className="h-3 w-3" />
                            Em análise
                          </Badge>
                        )}
                        {item.status_validacao === "aprovado" && (
                          <Badge variant="success" className="gap-1">
                            <CheckCircle2 className="h-3 w-3" />
                            Aprovado
                          </Badge>
                        )}
                        {item.status_validacao === "recusado" && (
                          <Badge variant="destructive" className="gap-1">
                            <XCircle className="h-3 w-3" />
                            Recusado
                          </Badge>
                        )}
                      </div>

                      <CardDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          Pago em {formatDateBR(item.data_pagamento)}
                        </span>
                        <span>•</span>
                        <span>Enviado em {formatDateTimeBRT(item.created_at)}</span>
                        {item.data_avaliacao && (
                          <>
                            <span>•</span>
                            <span>
                              Avaliado em {formatDateTimeBRT(item.data_avaliacao)}
                            </span>
                          </>
                        )}
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3 pt-0">
                  {/* Parcela alvo inicial */}
                  {item.parcela_alvo && (
                    <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700 sm:text-sm">
                      <span className="font-medium text-slate-500">
                        Parcela selecionada:{" "}
                      </span>
                      <span className="font-semibold text-slate-900">
                        {item.parcela_alvo.descricao}
                      </span>{" "}
                      <span className="text-slate-500">
                        ({formatMesReferencia(item.parcela_alvo.mes_referencia)})
                      </span>
                    </div>
                  )}

                  {/* Detalhamento de alocações (cascata) para aprovados */}
                  {item.status_validacao === "aprovado" && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 text-xs text-emerald-950 sm:text-sm">
                      <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-emerald-900">
                        <Layers className="h-4 w-4 text-emerald-700" />
                        <span>Onde o pagamento foi aplicado</span>
                      </div>

                      {item.alocacoes.length > 0 ? (
                        <div className="space-y-1">
                          <ul className="space-y-1">
                            {item.alocacoes.map((aloc) => (
                              <li
                                key={aloc.id}
                                className="flex items-center justify-between gap-2 text-xs sm:text-sm"
                              >
                                <span className="text-slate-700">
                                  {aloc.parcela
                                    ? `${aloc.parcela.descricao} (${formatMesReferencia(
                                        aloc.parcela.mes_referencia
                                      )})`
                                    : "Parcela vinculada"}
                                </span>
                                <span className="shrink-0 font-semibold text-emerald-800">
                                  {formatCurrencyBRL(aloc.valor_alocado)}
                                </span>
                              </li>
                            ))}
                          </ul>
                          {diferencaSaldo > 0.005 && (
                            <p className="pt-1 text-xs text-emerald-800/90">
                              Diferença de {formatCurrencyBRL(diferencaSaldo)}{" "}
                              aplicada no saldo da conta (quitação de saldo
                              negativo anterior ou crédito disponível).
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="text-xs text-emerald-800">
                          Valor aplicado diretamente no saldo da conta (quitação
                          de saldo negativo ou crédito disponível).
                        </p>
                      )}
                    </div>
                  )}

                  {/* Motivo da recusa */}
                  {item.status_validacao === "recusado" && (
                    <div className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900 sm:text-sm">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                        <div className="space-y-1">
                          <p className="font-semibold">Motivo da recusa</p>
                          <p className="text-red-800">
                            {item.motivo_recusa ||
                              "Não informado pela tesouraria."}
                          </p>
                        </div>
                      </div>
                      <div>
                        <Link
                          href="/aluno"
                          className="inline-flex items-center text-xs font-semibold text-red-700 underline underline-offset-2 hover:text-red-900"
                        >
                          Voltar para Minhas Parcelas e enviar novamente
                        </Link>
                      </div>
                    </div>
                  )}

                  {/* Rodapé com metadados do arquivo e botão de visualização */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      {isPdf ? (
                        <FileText className="h-4 w-4 text-slate-400" />
                      ) : (
                        <ImageIcon className="h-4 w-4 text-slate-400" />
                      )}
                      <span>
                        {isPdf ? "PDF" : "Imagem WebP"} •{" "}
                        {formatFileSize(item.comprovante_tamanho_bytes)}
                      </span>
                    </div>

                    {item.arquivo_excluido ? (
                      <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                        <Archive className="h-3.5 w-3.5 text-slate-400" />
                        Arquivo removido pela política de retenção — registro
                        contábil mantido
                      </span>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setComprovanteSelecionado(item)}
                      >
                        <Eye className="mr-1.5 h-3.5 w-3.5" />
                        Ver comprovante
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <ComprovanteViewerDialog
        comprovante={comprovanteSelecionado}
        onClose={() => setComprovanteSelecionado(null)}
      />
    </div>
  );
}
