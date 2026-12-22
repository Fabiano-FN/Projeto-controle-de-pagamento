"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Hash,
  Image as ImageIcon,
  Info,
  Search,
  User,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import {
  formatCurrencyBRL,
  formatDateBR,
  formatMesReferencia,
} from "@/features/parcelas/validations/parcela";
import { AprovarPagamentoDialog } from "@/features/aprovacoes/components/aprovar-pagamento-dialog";
import { ComprovantePreviewPane } from "@/features/aprovacoes/components/comprovante-preview-pane";
import {
  getDuplicidadeSeveridade,
  type AprovacaoResultado,
  type FilaAprovacaoItem,
  type StatusValidacao,
} from "@/features/aprovacoes/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type FiltroFila = "todos" | "duplicados" | "imagens" | "pdfs";

interface FilaAprovacaoWorkspaceProps {
  itens: FilaAprovacaoItem[];
}

const STATUS_VALIDACAO_MAP: Record<
  StatusValidacao,
  { label: string; variant: "warning" | "success" | "destructive" }
> = {
  aguardando: { label: "Em análise", variant: "warning" },
  aprovado: { label: "Aprovado", variant: "success" },
  recusado: { label: "Recusado", variant: "destructive" },
};

function formatDateTimeBR(isoTimestamp: string): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(isoTimestamp));
  } catch {
    return isoTimestamp;
  }
}

export function FilaAprovacaoWorkspace({ itens }: FilaAprovacaoWorkspaceProps) {
  const router = useRouter();
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<FiltroFila>("todos");
  const [selectedId, setSelectedId] = useState<string | null>(
    itens[0]?.id ?? null
  );
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [aprovarDialogOpen, setAprovarDialogOpen] = useState(false);
  const [ultimoFeedback, setUltimoFeedback] = useState<{
    alunoNome: string;
    valorInformado: number;
    resultado: AprovacaoResultado;
  } | null>(null);

  const resumo = useMemo(() => {
    const totalValor = itens.reduce((acc, i) => acc + i.valor_informado, 0);
    let totalCriticos = 0;
    let totalReenviosRecusados = 0;

    for (const item of itens) {
      const sev = getDuplicidadeSeveridade(item.duplicados);
      if (sev === "critico") totalCriticos += 1;
      else if (sev === "reenvio_recusado") totalReenviosRecusados += 1;
    }

    return {
      total: itens.length,
      totalValor,
      totalCriticos,
      totalReenviosRecusados,
    };
  }, [itens]);

  const itensFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();

    return itens.filter((item) => {
      if (filtro === "duplicados" && item.duplicados.length === 0) {
        return false;
      }
      if (
        filtro === "imagens" &&
        item.comprovante_mime_type === "application/pdf"
      ) {
        return false;
      }
      if (
        filtro === "pdfs" &&
        item.comprovante_mime_type !== "application/pdf"
      ) {
        return false;
      }

      if (!termo) return true;

      const campos = [
        item.aluno.nome_completo,
        item.aluno.email,
        item.aluno.matricula_ou_turma ?? "",
        item.parcela_alvo?.descricao ?? "",
        item.parcela_alvo
          ? formatMesReferencia(item.parcela_alvo.mes_referencia)
          : "",
      ];

      return campos.some((c) => c.toLowerCase().includes(termo));
    });
  }, [itens, busca, filtro]);

  const selectedItem = useMemo(() => {
    if (itensFiltrados.length === 0) return null;
    return (
      itensFiltrados.find((item) => item.id === selectedId) ??
      itensFiltrados[0]
    );
  }, [itensFiltrados, selectedId]);

  useEffect(() => {
    if (!selectedItem && itensFiltrados[0]) {
      setSelectedId(itensFiltrados[0].id);
    } else if (
      selectedItem &&
      selectedId !== selectedItem.id
    ) {
      setSelectedId(selectedItem.id);
    }
  }, [selectedItem, selectedId, itensFiltrados]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (aprovarDialogOpen || itensFiltrados.length <= 1) return;

      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") {
        return;
      }

      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") {
        return;
      }

      event.preventDefault();
      const currentIndex = itensFiltrados.findIndex(
        (i) => i.id === selectedItem?.id
      );
      const safeIndex = currentIndex === -1 ? 0 : currentIndex;
      const nextIndex =
        event.key === "ArrowDown"
          ? Math.min(itensFiltrados.length - 1, safeIndex + 1)
          : Math.max(0, safeIndex - 1);

      setSelectedId(itensFiltrados[nextIndex].id);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [aprovarDialogOpen, itensFiltrados, selectedItem]);

  const handleSelectItem = (id: string) => {
    setSelectedId(id);
    setMobileDetailOpen(true);
  };

  const handleApproved = (
    resultado: AprovacaoResultado,
    itemAprovado: FilaAprovacaoItem
  ) => {
    setAprovarDialogOpen(false);
    setMobileDetailOpen(false);
    setUltimoFeedback({
      alunoNome: itemAprovado.aluno.nome_completo,
      valorInformado: itemAprovado.valor_informado,
      resultado,
    });

    const proximoItem = itensFiltrados.find((i) => i.id !== itemAprovado.id);
    setSelectedId(proximoItem?.id ?? null);
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            Fila de Aprovação de Pagamentos
          </h2>
          <p className="text-sm text-slate-500">
            Conferência de comprovantes em ordem de envio (mais antigos primeiro).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="bg-white px-3 py-1 text-xs">
            <Clock className="mr-1.5 h-3.5 w-3.5 text-amber-600" />
            {resumo.total} aguardando ({formatCurrencyBRL(resumo.totalValor)})
          </Badge>
          {resumo.totalCriticos > 0 && (
            <Badge variant="destructive" className="px-3 py-1 text-xs">
              <AlertTriangle className="mr-1.5 h-3.5 w-3.5" />
              {resumo.totalCriticos}{" "}
              {resumo.totalCriticos === 1
                ? "alerta crítico de hash"
                : "alertas críticos de hash"}
            </Badge>
          )}
          {resumo.totalReenviosRecusados > 0 && (
            <Badge variant="warning" className="px-3 py-1 text-xs">
              <Info className="mr-1.5 h-3.5 w-3.5" />
              {resumo.totalReenviosRecusados}{" "}
              {resumo.totalReenviosRecusados === 1
                ? "reenvio de recusado"
                : "reenvios de recusado"}
            </Badge>
          )}
        </div>
      </div>

      {ultimoFeedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
              <div className="space-y-1">
                <p className="font-semibold">
                  Pagamento de {ultimoFeedback.alunoNome} aprovado (
                  {formatCurrencyBRL(ultimoFeedback.valorInformado)})
                </p>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-emerald-800">
                  {ultimoFeedback.resultado.saldo_negativo_quitado > 0 && (
                    <span>
                      Quitou saldo negativo:{" "}
                      <strong>
                        {formatCurrencyBRL(
                          ultimoFeedback.resultado.saldo_negativo_quitado
                        )}
                      </strong>
                    </span>
                  )}
                  {ultimoFeedback.resultado.alocacoes.length > 0 && (
                    <span>
                      Alocações:{" "}
                      {ultimoFeedback.resultado.alocacoes
                        .map(
                          (a) =>
                            `${formatMesReferencia(a.mes_referencia)} (${formatCurrencyBRL(
                              a.valor_alocado
                            )}${a.quitou ? " • quitada" : " • parcial"})`
                        )
                        .join(", ")}
                    </span>
                  )}
                  {ultimoFeedback.resultado.saldo_gerado > 0 && (
                    <span>
                      Crédito gerado:{" "}
                      <strong>
                        {formatCurrencyBRL(ultimoFeedback.resultado.saldo_gerado)}
                      </strong>
                    </span>
                  )}
                  {ultimoFeedback.resultado.saldo_negativo_gerado > 0 && (
                    <span className="text-amber-800">
                      Saldo negativo gerado (3º pag. menor):{" "}
                      <strong>
                        {formatCurrencyBRL(
                          ultimoFeedback.resultado.saldo_negativo_gerado
                        )}
                      </strong>
                    </span>
                  )}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setUltimoFeedback(null)}
              className="rounded-md p-1 text-emerald-700 hover:bg-emerald-100"
              aria-label="Fechar aviso"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {itens.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <p className="text-base font-semibold text-slate-900">
                Nenhum pagamento aguardando aprovação
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Todos os comprovantes enviados pelos alunos já foram avaliados.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Busca e filtros rápidos */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar por aluno, turma, e-mail ou parcela..."
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "todos", label: "Todos" },
                  { id: "duplicados", label: "Alertas de duplicidade" },
                  { id: "imagens", label: "Imagens" },
                  { id: "pdfs", label: "PDFs" },
                ] as { id: FiltroFila; label: string }[]
              ).map((tab) => (
                <Button
                  key={tab.id}
                  type="button"
                  size="sm"
                  variant={filtro === tab.id ? "default" : "outline"}
                  className={cn(
                    filtro === tab.id &&
                      "bg-emerald-700 text-white hover:bg-emerald-800"
                  )}
                  onClick={() => setFiltro(tab.id)}
                >
                  {tab.label}
                </Button>
              ))}
            </div>
          </div>

          {itensFiltrados.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-slate-500">
                Nenhum comprovante encontrado com os filtros atuais.
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* MASTER: Lista da fila */}
              <div
                className={cn(
                  "lg:col-span-4",
                  mobileDetailOpen ? "hidden lg:block" : "block"
                )}
              >
                <Card className="overflow-hidden">
                  <CardHeader className="border-b border-slate-100 bg-slate-50/70 px-4 py-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-sm font-semibold text-slate-800">
                        Fila ({itensFiltrados.length})
                      </CardTitle>
                      <span className="text-[11px] text-slate-500">
                        Use ↑ ↓ para navegar
                      </span>
                    </div>
                  </CardHeader>

                  <div className="max-h-[72vh] divide-y divide-slate-100 overflow-y-auto">
                    {itensFiltrados.map((item, idx) => {
                      const isSelected = selectedItem?.id === item.id;
                      const isPdf =
                        item.comprovante_mime_type === "application/pdf";
                      const severidade = getDuplicidadeSeveridade(
                        item.duplicados
                      );

                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectItem(item.id)}
                          className={cn(
                            "w-full px-4 py-3.5 text-left transition-colors",
                            isSelected
                              ? "border-l-4 border-l-emerald-700 bg-emerald-50/70"
                              : "hover:bg-slate-50"
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-900">
                                {idx + 1}. {item.aluno.nome_completo}
                              </p>
                              <p className="truncate text-xs text-slate-500">
                                {item.aluno.matricula_ou_turma ||
                                  item.aluno.email}
                              </p>
                            </div>
                            <span className="shrink-0 text-sm font-bold text-slate-900">
                              {formatCurrencyBRL(item.valor_informado)}
                            </span>
                          </div>

                          <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
                            <span className="text-xs text-slate-500">
                              Pago em {formatDateBR(item.data_pagamento)}
                            </span>

                            <div className="flex items-center gap-1.5">
                              {severidade === "critico" && (
                                <Badge
                                  variant="destructive"
                                  className="px-1.5 py-0 text-[10px]"
                                >
                                  <AlertTriangle className="mr-1 h-3 w-3" />
                                  Hash crítico
                                </Badge>
                              )}
                              {severidade === "reenvio_recusado" && (
                                <Badge
                                  variant="warning"
                                  className="px-1.5 py-0 text-[10px]"
                                >
                                  <Info className="mr-1 h-3 w-3" />
                                  Reenvio recusado
                                </Badge>
                              )}
                              <Badge
                                variant="outline"
                                className="px-1.5 py-0 text-[10px]"
                              >
                                {isPdf ? (
                                  <>
                                    <FileText className="mr-1 h-3 w-3" />
                                    PDF
                                  </>
                                ) : (
                                  <>
                                    <ImageIcon className="mr-1 h-3 w-3" />
                                    IMG
                                  </>
                                )}
                              </Badge>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </Card>
              </div>

              {/* DETAIL: Painel de conferência */}
              {selectedItem && (
                <div
                  className={cn(
                    "lg:col-span-8",
                    mobileDetailOpen ? "block" : "hidden lg:block"
                  )}
                >
                  <div className="mb-3 lg:hidden">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setMobileDetailOpen(false)}
                    >
                      <ArrowLeft className="mr-1.5 h-4 w-4" />
                      Voltar para a fila
                    </Button>
                  </div>

                  <Card>
                    <CardHeader className="border-b border-slate-100 pb-4">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <CardTitle className="text-lg">
                              {selectedItem.aluno.nome_completo}
                            </CardTitle>
                            <Badge variant="warning">Em análise</Badge>
                          </div>
                          <CardDescription className="mt-1">
                            {selectedItem.aluno.matricula_ou_turma
                              ? `${selectedItem.aluno.matricula_ou_turma} • `
                              : ""}
                            {selectedItem.aluno.email} • Enviado em{" "}
                            {formatDateTimeBR(selectedItem.created_at)}
                          </CardDescription>
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-5 pt-5">
                      {/* Alerta de Hash Duplicado por severidade (Opção B) */}
                      {(() => {
                        const severidade = getDuplicidadeSeveridade(
                          selectedItem.duplicados
                        );
                        if (severidade === "nenhuma") return null;

                        const isCritico = severidade === "critico";

                        return (
                          <div
                            className={cn(
                              "rounded-xl border p-4 text-sm",
                              isCritico
                                ? "border-red-200 bg-red-50 text-red-900"
                                : "border-amber-200 bg-amber-50 text-amber-900"
                            )}
                          >
                            <div className="flex items-start gap-2.5">
                              {isCritico ? (
                                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                              ) : (
                                <Info className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                              )}
                              <div className="flex-1 space-y-2">
                                <div>
                                  <p className="font-semibold">
                                    {isCritico
                                      ? "Alerta crítico: comprovante com hash SHA-256 já aprovado ou em análise"
                                      : "Aviso informativo: reenvio de comprovante anteriormente recusado"}
                                  </p>
                                  <p
                                    className={cn(
                                      "text-xs",
                                      isCritico
                                        ? "text-red-700"
                                        : "text-amber-800"
                                    )}
                                  >
                                    {isCritico
                                      ? "Este arquivo já aparece em outro pagamento aprovado ou aguardando análise. Será exigida confirmação explícita antes de liberar a aprovação."
                                      : "Este arquivo corresponde apenas a envio(s) recusado(s) anteriormente (cenário comum quando o aluno corrige o valor informado e reenvia o mesmo comprovante)."}
                                  </p>
                                </div>
                                <ul className="space-y-1.5">
                                  {selectedItem.duplicados.map((dup) => {
                                    const badge =
                                      STATUS_VALIDACAO_MAP[dup.status_validacao];
                                    return (
                                      <li
                                        key={dup.id}
                                        className={cn(
                                          "flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-white/80 px-3 py-1.5 text-xs",
                                          isCritico
                                            ? "border-red-200/80"
                                            : "border-amber-200/80"
                                        )}
                                      >
                                        <span>
                                          <strong>{dup.aluno_nome}</strong> •{" "}
                                          {formatCurrencyBRL(
                                            dup.valor_informado
                                          )}{" "}
                                          em {formatDateBR(dup.data_pagamento)}
                                        </span>
                                        <Badge variant={badge.variant}>
                                          {badge.label}
                                        </Badge>
                                      </li>
                                    );
                                  })}
                                </ul>
                              </div>
                            </div>
                          </div>
                        );
                      })()}

                      {/* Conferência lado a lado: Comprovante vs Dados Financeiros */}
                      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                        <div className="xl:col-span-7">
                          <ComprovantePreviewPane
                            pagamentoId={selectedItem.id}
                            comprovantePath={selectedItem.comprovante_path}
                            mimeType={selectedItem.comprovante_mime_type}
                            tamanhoBytes={
                              selectedItem.comprovante_tamanho_bytes
                            }
                            arquivoExcluido={selectedItem.arquivo_excluido}
                            valorInformado={selectedItem.valor_informado}
                          />
                        </div>

                        <div className="space-y-4 xl:col-span-5">
                          {/* Valor informado e data */}
                          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                              Valor informado pelo aluno
                            </p>
                            <p className="mt-1 text-2xl font-bold text-slate-900">
                              {formatCurrencyBRL(selectedItem.valor_informado)}
                            </p>
                            <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                              <div className="flex items-center gap-2">
                                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                                <span>
                                  Data do pagamento:{" "}
                                  <strong className="text-slate-800">
                                    {formatDateBR(selectedItem.data_pagamento)}
                                  </strong>
                                </span>
                              </div>
                              {selectedItem.comprovante_hash && (
                                <div className="flex items-center gap-2">
                                  <Hash className="h-3.5 w-3.5 text-slate-400" />
                                  <span className="truncate font-mono text-[11px]">
                                    SHA-256:{" "}
                                    {selectedItem.comprovante_hash.slice(0, 16)}
                                    …
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Situação do Aluno (Saldo) */}
                          <div
                            className={cn(
                              "rounded-xl border p-4",
                              selectedItem.aluno.saldo_credito < 0
                                ? "border-red-200 bg-red-50/70"
                                : selectedItem.aluno.saldo_credito > 0
                                  ? "border-emerald-200 bg-emerald-50/70"
                                  : "border-slate-200 bg-white"
                            )}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
                                <Wallet className="h-3.5 w-3.5" />
                                Saldo do Aluno
                              </span>
                              <span
                                className={cn(
                                  "text-sm font-bold",
                                  selectedItem.aluno.saldo_credito < 0
                                    ? "text-red-700"
                                    : selectedItem.aluno.saldo_credito > 0
                                      ? "text-emerald-700"
                                      : "text-slate-700"
                                )}
                              >
                                {formatCurrencyBRL(
                                  selectedItem.aluno.saldo_credito
                                )}
                              </span>
                            </div>
                            {selectedItem.aluno.saldo_credito < 0 && (
                              <p className="mt-1.5 text-xs text-red-700">
                                O aluno possui saldo negativo. Na aprovação, o
                                valor será usado primeiro para abater essa
                                pendência.
                              </p>
                            )}
                            {selectedItem.aluno.saldo_credito > 0 && (
                              <p className="mt-1.5 text-xs text-emerald-700">
                                O aluno possui crédito disponível em conta.
                              </p>
                            )}
                          </div>

                          {/* Parcela Alvo Inicial */}
                          <div className="rounded-xl border border-slate-200 bg-white p-4">
                            <div className="flex items-center justify-between gap-2">
                              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
                                <User className="h-3.5 w-3.5" />
                                Parcela Alvo
                              </span>
                              {selectedItem.parcela_alvo && (
                                <Badge
                                  variant={
                                    selectedItem.parcela_alvo.situacao ===
                                    "atrasado"
                                      ? "destructive"
                                      : selectedItem.parcela_alvo.situacao ===
                                          "pago"
                                        ? "success"
                                        : "warning"
                                  }
                                >
                                  {selectedItem.parcela_alvo.situacao ===
                                  "atrasado"
                                    ? "Atrasado"
                                    : selectedItem.parcela_alvo.situacao ===
                                        "pago"
                                      ? "Pago"
                                      : "Pendente"}
                                </Badge>
                              )}
                            </div>

                            {selectedItem.parcela_alvo ? (
                              <div className="mt-2 space-y-2 text-xs">
                                <div>
                                  <p className="font-semibold text-slate-900">
                                    {selectedItem.parcela_alvo.descricao}
                                  </p>
                                  <p className="text-slate-500">
                                    {formatMesReferencia(
                                      selectedItem.parcela_alvo.mes_referencia
                                    )}{" "}
                                    • Vence em{" "}
                                    {formatDateBR(
                                      selectedItem.parcela_alvo.data_vencimento
                                    )}
                                  </p>
                                </div>

                                <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-center">
                                  <div>
                                    <p className="text-[10px] text-slate-500">
                                      Total
                                    </p>
                                    <p className="font-semibold text-slate-800">
                                      {formatCurrencyBRL(
                                        selectedItem.parcela_alvo.valor_original
                                      )}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="text-[10px] text-slate-500">
                                      Pago
                                    </p>
                                    <p className="font-semibold text-emerald-700">
                                      {formatCurrencyBRL(
                                        selectedItem.parcela_alvo
                                          .valor_pago_acumulado
                                      )}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="text-[10px] text-slate-500">
                                      Restante
                                    </p>
                                    <p className="font-semibold text-amber-700">
                                      {formatCurrencyBRL(
                                        selectedItem.parcela_alvo.valor_pendente
                                      )}
                                    </p>
                                  </div>
                                </div>

                                <p className="text-slate-600">
                                  Tentativas utilizadas:{" "}
                                  <strong>
                                    {selectedItem.parcela_alvo.qtd_alocacoes} de
                                    3
                                  </strong>
                                </p>

                                {selectedItem.parcela_alvo.qtd_alocacoes ===
                                  2 &&
                                  selectedItem.valor_informado <
                                    selectedItem.parcela_alvo
                                      .valor_pendente && (
                                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-800">
                                      Atenção: este é o 3º pagamento da parcela
                                      e o valor é menor que o restante. Ao
                                      aprovar, a diferença será lançada como
                                      saldo negativo.
                                    </div>
                                  )}
                              </div>
                            ) : (
                              <p className="mt-2 text-xs text-slate-500">
                                Envio sem parcela alvo específica (será alocado
                                nas parcelas em aberto por ordem cronológica na
                                aprovação).
                              </p>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Barra de ações (Etapa 4.2 — Aprovação; 4.3 — Recusa) */}
                      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="text-xs text-slate-600">
                          <p className="font-semibold text-slate-800">
                            Decisão da Tesouraria
                          </p>
                          <p>
                            A aprovação utiliza exatamente{" "}
                            <strong>
                              {formatCurrencyBRL(selectedItem.valor_informado)}
                            </strong>{" "}
                            (informado pelo aluno).
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            disabled
                            title="Será integrado na Etapa 4.3"
                          >
                            <XCircle className="mr-1.5 h-4 w-4" />
                            Recusar (Etapa 4.3)
                          </Button>
                          <Button
                            type="button"
                            onClick={() => setAprovarDialogOpen(true)}
                            className="bg-emerald-700 text-white hover:bg-emerald-800"
                          >
                            <CheckCircle2 className="mr-1.5 h-4 w-4" />
                            Aprovar pagamento
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              )}
            </div>
          )}
        </>
      )}

      <AprovarPagamentoDialog
        open={aprovarDialogOpen}
        onOpenChange={setAprovarDialogOpen}
        item={selectedItem}
        onApproved={handleApproved}
      />
    </div>
  );
}
