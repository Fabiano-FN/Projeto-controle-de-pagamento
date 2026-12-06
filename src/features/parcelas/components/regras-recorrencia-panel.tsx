"use client";

import { useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Database,
  PauseCircle,
  PlayCircle,
  PlusCircle,
  RefreshCw,
  Trash2,
} from "lucide-react";
import {
  alternarStatusRegraAction,
  criarRegraRecorrenciaAction,
  excluirRegraRecorrenciaAction,
  executarRecorrenciaAgoraAction,
} from "@/features/parcelas/actions/recorrencia-actions";
import {
  formatCurrencyBRL,
  formatMesReferencia,
  getCurrentYearMonth,
  parseCurrencyInput,
} from "@/features/parcelas/validations/parcela";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export interface RegraRecorrenciaRow {
  id: string;
  descricao_base: string;
  valor_original: number;
  dia_vencimento: number;
  turma_filtro: string | null;
  mes_inicio: string;
  mes_fim: string | null;
  ativa: boolean;
  ultima_execucao_mes: string | null;
  created_at: string;
}

interface RegrasRecorrenciaPanelProps {
  regras: RegraRecorrenciaRow[];
  turmasDisponiveis: string[];
  migrationMissing: boolean;
}

export function RegrasRecorrenciaPanel({
  regras,
  turmasDisponiveis,
  migrationMissing,
}: RegrasRecorrenciaPanelProps) {
  const mesAtualPadrao = getCurrentYearMonth();

  // Modal de nova regra
  const [createOpen, setCreateOpen] = useState(false);
  const [descricaoBase, setDescricaoBase] = useState("Mensalidade");
  const [valorStr, setValorStr] = useState("");
  const [diaVencimento, setDiaVencimento] = useState("10");
  const [turmaFiltro, setTurmaFiltro] = useState("todas");
  const [mesInicio, setMesInicio] = useState(mesAtualPadrao);
  const [mesFim, setMesFim] = useState("");
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Execução sob demanda
  const [mesExecucao, setMesExecucao] = useState(mesAtualPadrao);
  const [runLoading, setRunLoading] = useState(false);

  // Ações por linha
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deletingRegra, setDeletingRegra] =
    useState<RegraRecorrenciaRow | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Banner de feedback
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);

    const valorNum = parseCurrencyInput(valorStr);
    if (!Number.isFinite(valorNum) || valorNum <= 0) {
      setCreateError("Informe um valor numérico válido maior que zero.");
      return;
    }

    setCreateLoading(true);
    const result = await criarRegraRecorrenciaAction({
      descricaoBase,
      valorOriginal: valorNum,
      diaVencimento: Number(diaVencimento),
      turmaFiltro: turmaFiltro === "todas" ? null : turmaFiltro,
      mesInicio,
      mesFim: mesFim.trim() || null,
    });
    setCreateLoading(false);

    if (!result.success) {
      setCreateError(result.error ?? "Erro ao criar regra automática.");
      return;
    }

    setCreateOpen(false);
    setValorStr("");
    setMesFim("");
    setFeedback({
      type: "success",
      message:
        'Regra de cobrança automática criada! Ela rodará automaticamente todo dia 1º às 08h00 (ou você pode clicar em "Executar Agora").',
    });
  }

  async function handleRunNow() {
    setFeedback(null);
    setRunLoading(true);
    const result = await executarRecorrenciaAgoraAction(mesExecucao);
    setRunLoading(false);

    if (!result.success || !result.data) {
      setFeedback({
        type: "error",
        message:
          result.error ?? "Erro ao executar as regras automáticas agora.",
      });
      return;
    }

    const {
      mes_referencia,
      regras_processadas,
      parcelas_criadas,
      ignoradas_duplicadas,
    } = result.data;

    setFeedback({
      type: "success",
      message: `Execução concluída para ${formatMesReferencia(
        mes_referencia
      )}: ${regras_processadas} regra(s) processada(s), ${parcelas_criadas} parcela(s) gerada(s) e ${ignoradas_duplicadas} ignorada(s) por já existirem.`,
    });
  }

  async function handleToggleStatus(regra: RegraRecorrenciaRow) {
    setFeedback(null);
    setBusyId(regra.id);
    const result = await alternarStatusRegraAction({
      regraId: regra.id,
      novaAtiva: !regra.ativa,
    });
    setBusyId(null);

    if (!result.success) {
      setFeedback({
        type: "error",
        message: result.error ?? "Erro ao alterar status da regra.",
      });
      return;
    }

    setFeedback({
      type: "success",
      message: !regra.ativa
        ? `Regra "${regra.descricao_base}" reativada.`
        : `Regra "${regra.descricao_base}" pausada.`,
    });
  }

  async function handleConfirmDelete() {
    if (!deletingRegra) return;
    setDeleteLoading(true);
    const result = await excluirRegraRecorrenciaAction(deletingRegra.id);
    setDeleteLoading(false);

    if (!result.success) {
      setDeletingRegra(null);
      setFeedback({
        type: "error",
        message: result.error ?? "Erro ao excluir regra.",
      });
      return;
    }

    setDeletingRegra(null);
    setFeedback({
      type: "success",
      message:
        "Regra automática excluída (parcelas já lançadas anteriormente permanecem intactas).",
    });
  }

  if (migrationMissing) {
    return (
      <Card className="border-amber-200 bg-amber-50/70">
        <CardHeader>
          <div className="flex items-center gap-2 text-amber-800">
            <Database className="h-5 w-5" />
            <CardTitle className="text-lg">
              Migração SQL Pendente no Supabase
            </CardTitle>
          </div>
          <CardDescription className="text-amber-900/80">
            Para habilitar as Cobranças Automáticas Mensais via{" "}
            <code>pg_cron</code>, execute o arquivo{" "}
            <code>supabase/migrations/001_cobrancas_recorrentes.sql</code> no{" "}
            <strong>SQL Editor</strong> do seu painel Supabase e recarregue esta
            página.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho e Execução Manual */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <CardTitle className="text-lg">
                  Regras de Cobrança Automática Mensal
                </CardTitle>
                <CardDescription>
                  Agendamento nativo via <strong>pg_cron</strong> (100% gratuito
                  no Supabase): todo dia 1º às 08h00 o banco gera as parcelas
                  automaticamente e abate saldos positivos.
                </CardDescription>
              </div>

              <Dialog
                open={createOpen}
                onOpenChange={(open) => {
                  setCreateOpen(open);
                  setCreateError(null);
                }}
              >
                <DialogTrigger asChild>
                  <Button className="shrink-0">
                    <PlusCircle className="h-4 w-4" />
                    Nova Regra Automática
                  </Button>
                </DialogTrigger>

                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Nova Regra de Cobrança Automática</DialogTitle>
                    <DialogDescription>
                      O sistema gerará automaticamente uma parcela por mês no
                      formato{" "}
                      <strong>
                        &ldquo;{descricaoBase || "Mensalidade"}{" "}
                        {formatMesReferencia(mesInicio)}&rdquo;
                      </strong>
                      .
                    </DialogDescription>
                  </DialogHeader>

                  <form onSubmit={handleCreateSubmit} className="space-y-4 pt-1">
                    {createError && (
                      <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{createError}</span>
                      </div>
                    )}

                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="regra-desc">Descrição Base *</Label>
                      <Input
                        id="regra-desc"
                        placeholder="Ex.: Mensalidade"
                        value={descricaoBase}
                        onChange={(e) => setDescricaoBase(e.target.value)}
                        required
                      />
                      <p className="text-[11px] text-slate-500">
                        O mês/ano será acrescentado automaticamente a cada
                        geração mensal.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="regra-valor">Valor Mensal (R$) *</Label>
                        <Input
                          id="regra-valor"
                          placeholder="50,00"
                          inputMode="decimal"
                          value={valorStr}
                          onChange={(e) => setValorStr(e.target.value)}
                          required
                        />
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="regra-dia">
                          Dia do Vencimento (1 a 28) *
                        </Label>
                        <Input
                          id="regra-dia"
                          type="number"
                          min={1}
                          max={28}
                          value={diaVencimento}
                          onChange={(e) => setDiaVencimento(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="regra-turma">Público-Alvo</Label>
                      <select
                        id="regra-turma"
                        value={turmaFiltro}
                        onChange={(e) => setTurmaFiltro(e.target.value)}
                        className="h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      >
                        <option value="todas">
                          Todos os alunos ativos (incluindo novos cadastros)
                        </option>
                        {turmasDisponiveis.map((turma) => (
                          <option key={turma} value={turma}>
                            Apenas {turma}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="regra-inicio">Mês de Início *</Label>
                        <Input
                          id="regra-inicio"
                          type="month"
                          value={mesInicio}
                          onChange={(e) => setMesInicio(e.target.value)}
                          required
                        />
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="regra-fim">
                          Mês Final (opcional)
                        </Label>
                        <Input
                          id="regra-fim"
                          type="month"
                          value={mesFim}
                          onChange={(e) => setMesFim(e.target.value)}
                        />
                        <p className="text-[11px] text-slate-500">
                          Deixe em branco para rodar todo mês até pausar.
                        </p>
                      </div>
                    </div>

                    <DialogFooter>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setCreateOpen(false)}
                      >
                        Cancelar
                      </Button>
                      <Button type="submit" disabled={createLoading}>
                        {createLoading ? "Salvando..." : "Salvar Regra"}
                      </Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          </CardHeader>
        </Card>

        {/* Execução Manual / Sob Demanda */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Executar Agora</CardTitle>
              <CalendarClock className="h-4 w-4 text-emerald-700" />
            </div>
            <CardDescription className="text-xs">
              Rode manualmente para gerar ou testar um mês sem esperar o dia 1º
              (seguro contra duplicatas).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <Input
              type="month"
              value={mesExecucao}
              onChange={(e) => setMesExecucao(e.target.value)}
            />
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={handleRunNow}
              disabled={runLoading || regras.length === 0}
            >
              <RefreshCw
                className={`h-4 w-4 ${runLoading ? "animate-spin" : ""}`}
              />
              {runLoading
                ? "Processando..."
                : `Gerar ${formatMesReferencia(mesExecucao)}`}
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Banner de Feedback */}
      {feedback && (
        <div
          className={`flex items-center justify-between rounded-lg border p-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs underline"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Tabela de Regras */}
      <Card>
        <CardContent className="pt-6">
          {regras.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 py-12 text-center text-sm text-slate-500">
              Nenhuma regra automática cadastrada ainda. Clique em &ldquo;Nova
              Regra Automática&rdquo; para agendar mensalidades recorrentes.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                    <th className="py-3 pr-4">Descrição Base</th>
                    <th className="px-4 py-3">Valor / Vencimento</th>
                    <th className="px-4 py-3">Público-Alvo</th>
                    <th className="px-4 py-3">Período</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="py-3 pl-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {regras.map((regra) => {
                    const isBusy = busyId === regra.id;

                    return (
                      <tr
                        key={regra.id}
                        className={
                          regra.ativa
                            ? "hover:bg-slate-50/80"
                            : "bg-slate-50 opacity-65"
                        }
                      >
                        <td className="py-3 pr-4">
                          <div className="font-medium text-slate-900">
                            {regra.descricao_base}
                          </div>
                          <div className="text-xs text-slate-500">
                            Última execução:{" "}
                            {regra.ultima_execucao_mes
                              ? formatMesReferencia(regra.ultima_execucao_mes)
                              : "Ainda não executada"}
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3">
                          <div className="font-medium text-slate-900">
                            {formatCurrencyBRL(regra.valor_original)}
                          </div>
                          <div className="text-xs text-slate-500">
                            Todo dia {String(regra.dia_vencimento).padStart(2, "0")}
                          </div>
                        </td>

                        <td className="px-4 py-3 text-slate-700">
                          {regra.turma_filtro || "Todos os alunos ativos"}
                        </td>

                        <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-700">
                          <div>Início: {formatMesReferencia(regra.mes_inicio)}</div>
                          <div className="text-slate-500">
                            Fim:{" "}
                            {regra.mes_fim
                              ? formatMesReferencia(regra.mes_fim)
                              : "Contínuo (até pausar)"}
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3">
                          <Badge variant={regra.ativa ? "success" : "secondary"}>
                            {regra.ativa ? "Ativa" : "Pausada"}
                          </Badge>
                        </td>

                        <td className="whitespace-nowrap py-3 pl-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleToggleStatus(regra)}
                              disabled={isBusy}
                            >
                              {regra.ativa ? (
                                <>
                                  <PauseCircle className="h-3.5 w-3.5 text-amber-600" />
                                  Pausar
                                </>
                              ) : (
                                <>
                                  <PlayCircle className="h-3.5 w-3.5 text-emerald-600" />
                                  Reativar
                                </>
                              )}
                            </Button>

                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setDeletingRegra(regra)}
                              disabled={isBusy}
                              title="Excluir regra automática"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-red-600" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal de Confirmação de Exclusão */}
      <Dialog
        open={!!deletingRegra}
        onOpenChange={(open) => !open && setDeletingRegra(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir Regra Automática</DialogTitle>
            <DialogDescription>
              Tem certeza que deseja excluir a regra{" "}
              <strong>{deletingRegra?.descricao_base}</strong>? Parcelas que já
              foram lançadas em meses anteriores permanecerão normalmente no
              histórico.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeletingRegra(null)}
              disabled={deleteLoading}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={deleteLoading}
            >
              {deleteLoading ? "Excluindo..." : "Confirmar Exclusão"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
