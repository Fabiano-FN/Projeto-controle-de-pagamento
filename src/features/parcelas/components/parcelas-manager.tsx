"use client";

import { useMemo, useState } from "react";
import {
  PlusCircle,
  Search,
  Pencil,
  Trash2,
  AlertCircle,
  CheckCircle2,
  CheckSquare,
  Square,
  Wallet,
  Calendar,
  CalendarClock,
  Receipt,
} from "lucide-react";
import {
  lancarParcelasAction,
  editarParcelaAction,
  excluirParcelaAction,
  excluirParcelasSelecionadasAction,
  excluirLoteParcelasAction,
} from "@/features/parcelas/actions/parcelas-actions";
import {
  addMonthsToYearMonth,
  formatCurrencyBRL,
  formatDateBR,
  formatMesReferencia,
  getCurrentYearMonth,
  getDefaultDueDateForMes,
  parseCurrencyInput,
  suggestDescricaoForMes,
} from "@/features/parcelas/validations/parcela";
import {
  RegrasRecorrenciaPanel,
  type RegraRecorrenciaRow,
} from "@/features/parcelas/components/regras-recorrencia-panel";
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

export interface AlunoAtivoOption {
  id: string;
  nome_completo: string;
  email: string;
  matricula_ou_turma: string | null;
  saldo_credito: number;
}

export interface ParcelaRow {
  id: string;
  aluno_id: string;
  aluno_nome: string;
  aluno_email: string;
  aluno_turma: string | null;
  descricao: string;
  mes_referencia: string;
  valor_original: number;
  valor_pago_acumulado: number;
  valor_pendente: number;
  data_vencimento: string;
  status: "pendente" | "pago";
  situacao: "pendente" | "atrasado" | "pago";
  qtd_alocacoes: number;
  tem_pagamento_em_analise: boolean;
  lote_id: string | null;
}

interface ParcelasManagerProps {
  alunosAtivos: AlunoAtivoOption[];
  initialParcelas: ParcelaRow[];
  regrasRecorrencia: RegraRecorrenciaRow[];
  migrationMissing: boolean;
}

export function ParcelasManager({
  alunosAtivos,
  initialParcelas,
  regrasRecorrencia,
  migrationMissing,
}: ParcelasManagerProps) {
  // Controle de Abas ("Parcelas Lançadas" vs "Cobranças Automáticas")
  const [activeTab, setActiveTab] = useState<"lancadas" | "automaticas">(
    "lancadas"
  );

  // Filtros da tabela de parcelas
  const [searchTerm, setSearchTerm] = useState("");
  const [mesFiltro, setMesFiltro] = useState("todos");
  const [turmaFiltro, setTurmaFiltro] = useState("todas");
  const [situacaoFiltro, setSituacaoFiltro] = useState<
    "todas" | "pendente" | "atrasado" | "pago"
  >("todas");

  // Banner de feedback global
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Estado do Modal de Lançamento em Lote / Individual
  const defaultMes = getCurrentYearMonth();
  const [createOpen, setCreateOpen] = useState(false);
  const [mesReferencia, setMesReferencia] = useState(defaultMes);
  const [descricao, setDescricao] = useState(
    suggestDescricaoForMes(defaultMes)
  );
  const [descricaoEditadaManualmente, setDescricaoEditadaManualmente] =
    useState(false);
  const [valorStr, setValorStr] = useState("");
  const [quantidadeMeses, setQuantidadeMeses] = useState("1");
  const [dataVencimento, setDataVencimento] = useState(
    getDefaultDueDateForMes(defaultMes)
  );
  const [buscaAlunoModal, setBuscaAlunoModal] = useState("");
  const [turmaModalFiltro, setTurmaModalFiltro] = useState("todas");
  const [selectedAlunoIds, setSelectedAlunoIds] = useState<string[]>([]);
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Estado do Modal de Edição (Regra 1A)
  const [editingParcela, setEditingParcela] = useState<ParcelaRow | null>(null);
  const [editDescricao, setEditDescricao] = useState("");
  const [editMesRef, setEditMesRef] = useState("");
  const [editValorStr, setEditValorStr] = useState("");
  const [editVencimento, setEditVencimento] = useState("");
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Estado do Modal de Exclusão (Regra 1A + Escopo de Carnê/Lote)
  const [deletingParcela, setDeletingParcela] = useState<ParcelaRow | null>(
    null
  );
  const [deleteScope, setDeleteScope] = useState<
    "unica" | "a_partir_mes" | "lote_inteiro"
  >("unica");
  const [deleteMesCorte, setDeleteMesCorte] = useState("");
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Seleção múltipla na tabela (Bulk Delete)
  const [selectedParcelaIds, setSelectedParcelaIds] = useState<string[]>([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleteLoading, setBulkDeleteLoading] = useState(false);

  // Opções únicas para filtros
  const turmasDisponiveis = useMemo(() => {
    const set = new Set<string>();
    alunosAtivos.forEach((a) => {
      if (a.matricula_ou_turma?.trim()) set.add(a.matricula_ou_turma.trim());
    });
    initialParcelas.forEach((p) => {
      if (p.aluno_turma?.trim()) set.add(p.aluno_turma.trim());
    });
    return Array.from(set).sort();
  }, [alunosAtivos, initialParcelas]);

  const mesesDisponiveis = useMemo(() => {
    const set = new Set<string>();
    initialParcelas.forEach((p) => set.add(p.mes_referencia));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [initialParcelas]);

  // Alunos filtrados dentro do modal de lançamento
  const alunosFiltradosModal = useMemo(() => {
    const query = buscaAlunoModal.trim().toLowerCase();
    return alunosAtivos.filter((aluno) => {
      if (
        turmaModalFiltro !== "todas" &&
        (aluno.matricula_ou_turma?.trim() ?? "") !== turmaModalFiltro
      ) {
        return false;
      }
      if (!query) return true;
      return (
        aluno.nome_completo.toLowerCase().includes(query) ||
        aluno.email.toLowerCase().includes(query) ||
        (aluno.matricula_ou_turma ?? "").toLowerCase().includes(query)
      );
    });
  }, [alunosAtivos, buscaAlunoModal, turmaModalFiltro]);

  // Parcelas filtradas na tabela principal
  const parcelasFiltradas = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return initialParcelas.filter((p) => {
      if (mesFiltro !== "todos" && p.mes_referencia !== mesFiltro) return false;
      if (
        turmaFiltro !== "todas" &&
        (p.aluno_turma?.trim() ?? "") !== turmaFiltro
      ) {
        return false;
      }
      if (situacaoFiltro !== "todas" && p.situacao !== situacaoFiltro) {
        return false;
      }
      if (!query) return true;
      return (
        p.aluno_nome.toLowerCase().includes(query) ||
        p.descricao.toLowerCase().includes(query) ||
        (p.aluno_turma ?? "").toLowerCase().includes(query)
      );
    });
  }, [initialParcelas, searchTerm, mesFiltro, turmaFiltro, situacaoFiltro]);

  // Totais dos cards de resumo (respeitando o filtro atual)
  const resumo = useMemo(() => {
    let pendentes = 0;
    let atrasadas = 0;
    let pagas = 0;
    let valorPendenteTotal = 0;

    parcelasFiltradas.forEach((p) => {
      if (p.situacao === "pago") {
        pagas += 1;
      } else if (p.situacao === "atrasado") {
        atrasadas += 1;
        valorPendenteTotal += Number(p.valor_pendente);
      } else {
        pendentes += 1;
        valorPendenteTotal += Number(p.valor_pendente);
      }
    });

    return { pendentes, atrasadas, pagas, valorPendenteTotal };
  }, [parcelasFiltradas]);

  function handleMesChange(novoMes: string) {
    setMesReferencia(novoMes);
    if (!descricaoEditadaManualmente) {
      setDescricao(suggestDescricaoForMes(novoMes));
    }
    setDataVencimento(getDefaultDueDateForMes(novoMes));
  }

  function toggleAlunoSelection(alunoId: string) {
    setSelectedAlunoIds((prev) =>
      prev.includes(alunoId)
        ? prev.filter((id) => id !== alunoId)
        : [...prev, alunoId]
    );
  }

  function handleSelectAllFiltered() {
    const idsVisiveis = alunosFiltradosModal.map((a) => a.id);
    const todosVisiveisSelecionados =
      idsVisiveis.length > 0 &&
      idsVisiveis.every((id) => selectedAlunoIds.includes(id));

    if (todosVisiveisSelecionados) {
      setSelectedAlunoIds((prev) =>
        prev.filter((id) => !idsVisiveis.includes(id))
      );
    } else {
      setSelectedAlunoIds((prev) =>
        Array.from(new Set([...prev, ...idsVisiveis]))
      );
    }
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);

    const valorNumero = parseCurrencyInput(valorStr);
    if (!Number.isFinite(valorNumero) || valorNumero <= 0) {
      setCreateError("Informe um valor numérico válido maior que zero.");
      return;
    }

    if (selectedAlunoIds.length === 0) {
      setCreateError("Selecione pelo menos 1 aluno na lista abaixo.");
      return;
    }

    const qtdMesesNum = Math.floor(Number(quantidadeMeses) || 1);
    if (qtdMesesNum < 1 || qtdMesesNum > 24) {
      setCreateError("A quantidade de meses do carnê deve estar entre 1 e 24.");
      return;
    }

    setCreateLoading(true);
    const result = await lancarParcelasAction({
      descricao,
      mesReferencia,
      valorOriginal: valorNumero,
      dataVencimento,
      alunoIds: selectedAlunoIds,
      quantidadeMeses: qtdMesesNum,
    });
    setCreateLoading(false);

    if (!result.success || !result.data) {
      setCreateError(result.error ?? "Erro ao lançar parcelas.");
      return;
    }

    const {
      criadas,
      ignoradasDuplicadas,
      abatidasPorSaldo,
      quitadasPorSaldo,
      mesesGerados,
    } = result.data;

    const partes: string[] = [
      `${criadas} ${
        criadas === 1 ? "parcela lançada" : "parcelas lançadas"
      } com sucesso${
        mesesGerados > 1 ? ` (carnê de ${mesesGerados} meses)` : ""
      }.`,
    ];
    if (abatidasPorSaldo > 0) {
      partes.push(
        `${abatidasPorSaldo} com abatimento automático de saldo (${quitadasPorSaldo} já quitada${
          quitadasPorSaldo === 1 ? "" : "s"
        }).`
      );
    }
    if (ignoradasDuplicadas > 0) {
      partes.push(
        `${ignoradasDuplicadas} ignorada${
          ignoradasDuplicadas === 1 ? "" : "s"
        } por já possuir cobrança idêntica no mês.`
      );
    }

    setCreateOpen(false);
    setSelectedAlunoIds([]);
    setValorStr("");
    setQuantidadeMeses("1");
    setBuscaAlunoModal("");
    setTurmaModalFiltro("todas");
    setFeedbackBanner({ type: "success", message: partes.join(" ") });
  }

  function openEditModal(parcela: ParcelaRow) {
    setEditingParcela(parcela);
    setEditDescricao(parcela.descricao);
    setEditMesRef(parcela.mes_referencia);
    setEditValorStr(Number(parcela.valor_original).toFixed(2).replace(".", ","));
    setEditVencimento(parcela.data_vencimento);
    setEditError(null);
  }

  async function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingParcela) return;

    setEditError(null);
    const valorNumero = parseCurrencyInput(editValorStr);
    if (!Number.isFinite(valorNumero) || valorNumero <= 0) {
      setEditError("Informe um valor numérico válido maior que zero.");
      return;
    }

    setEditLoading(true);
    const result = await editarParcelaAction({
      parcelaId: editingParcela.id,
      descricao: editDescricao,
      mesReferencia: editMesRef,
      valorOriginal: valorNumero,
      dataVencimento: editVencimento,
    });
    setEditLoading(false);

    if (!result.success) {
      setEditError(result.error ?? "Erro ao atualizar parcela.");
      return;
    }

    setEditingParcela(null);
    setFeedbackBanner({
      type: "success",
      message: "Parcela atualizada com sucesso.",
    });
  }

  function isParcelaElegivelExclusao(p: ParcelaRow): boolean {
    return (
      Number(p.valor_pago_acumulado) === 0 &&
      p.qtd_alocacoes === 0 &&
      !p.tem_pagamento_em_analise
    );
  }

  function openDeleteModal(parcela: ParcelaRow) {
    setDeletingParcela(parcela);
    setDeleteScope("unica");
    setDeleteMesCorte(parcela.mes_referencia);
  }

  // Informações do lote da parcela em exclusão (para prévia em tempo real)
  const loteDeleteInfo = useMemo(() => {
    if (!deletingParcela?.lote_id) return null;
    const todasDoLote = initialParcelas.filter(
      (p) => p.lote_id === deletingParcela.lote_id
    );
    const mesesDoLote = Array.from(
      new Set(todasDoLote.map((p) => p.mes_referencia))
    ).sort();

    const elegiveisInteiro = todasDoLote.filter(isParcelaElegivelExclusao);
    const preservadasInteiro = todasDoLote.length - elegiveisInteiro.length;

    const doCorte = deleteMesCorte
      ? todasDoLote.filter((p) => p.mes_referencia >= deleteMesCorte)
      : todasDoLote;
    const elegiveisCorte = doCorte.filter(isParcelaElegivelExclusao);
    const preservadasCorte = doCorte.length - elegiveisCorte.length;

    return {
      totalLote: todasDoLote.length,
      mesesDoLote,
      elegiveisInteiro: elegiveisInteiro.length,
      preservadasInteiro,
      elegiveisCorte: elegiveisCorte.length,
      preservadasCorte,
    };
  }, [deletingParcela, initialParcelas, deleteMesCorte]);

  // Parcelas filtradas elegíveis para seleção múltipla
  const parcelasFiltradasElegiveis = useMemo(
    () => parcelasFiltradas.filter(isParcelaElegivelExclusao),
    [parcelasFiltradas]
  );

  const allFilteredEligibleSelected =
    parcelasFiltradasElegiveis.length > 0 &&
    parcelasFiltradasElegiveis.every((p) => selectedParcelaIds.includes(p.id));

  function toggleParcelaSelection(parcelaId: string) {
    setSelectedParcelaIds((prev) =>
      prev.includes(parcelaId)
        ? prev.filter((id) => id !== parcelaId)
        : [...prev, parcelaId]
    );
  }

  function toggleSelectAllFilteredParcelas() {
    const idsElegiveis = parcelasFiltradasElegiveis.map((p) => p.id);
    if (allFilteredEligibleSelected) {
      setSelectedParcelaIds((prev) =>
        prev.filter((id) => !idsElegiveis.includes(id))
      );
    } else {
      setSelectedParcelaIds((prev) =>
        Array.from(new Set([...prev, ...idsElegiveis]))
      );
    }
  }

  async function handleConfirmBulkDelete() {
    if (selectedParcelaIds.length === 0) return;
    setBulkDeleteLoading(true);
    const result = await excluirParcelasSelecionadasAction(selectedParcelaIds);
    setBulkDeleteLoading(false);

    if (!result.success || !result.data) {
      setBulkDeleteOpen(false);
      setFeedbackBanner({
        type: "error",
        message:
          result.error ?? "Não foi possível excluir as parcelas selecionadas.",
      });
      return;
    }

    const { excluidas, preservadas } = result.data;
    setBulkDeleteOpen(false);
    setSelectedParcelaIds([]);
    setFeedbackBanner({
      type: "success",
      message: `${excluidas} ${
        excluidas === 1 ? "parcela excluída" : "parcelas excluídas"
      } com sucesso.${
        preservadas > 0
          ? ` ${preservadas} preservada(s) por já possuírem pagamento/análise.`
          : ""
      }`,
    });
  }

  async function handleConfirmDelete() {
    if (!deletingParcela) return;
    setDeleteLoading(true);

    if (deleteScope === "unica" || !deletingParcela.lote_id) {
      const result = await excluirParcelaAction(deletingParcela.id);
      setDeleteLoading(false);

      if (!result.success) {
        setDeletingParcela(null);
        setFeedbackBanner({
          type: "error",
          message: result.error ?? "Não foi possível excluir a parcela.",
        });
        return;
      }

      setSelectedParcelaIds((prev) =>
        prev.filter((id) => id !== deletingParcela.id)
      );
      setDeletingParcela(null);
      setFeedbackBanner({
        type: "success",
        message: "Parcela excluída com sucesso.",
      });
      return;
    }

    const result = await excluirLoteParcelasAction({
      loteId: deletingParcela.lote_id,
      mesCorte: deleteScope === "a_partir_mes" ? deleteMesCorte : null,
    });
    setDeleteLoading(false);

    if (!result.success || !result.data) {
      setDeletingParcela(null);
      setFeedbackBanner({
        type: "error",
        message: result.error ?? "Não foi possível excluir o lote/carnê.",
      });
      return;
    }

    const { excluidas, preservadas } = result.data;
    setSelectedParcelaIds([]);
    setDeletingParcela(null);
    setFeedbackBanner({
      type: "success",
      message: `${excluidas} ${
        excluidas === 1 ? "parcela do lote excluída" : "parcelas do lote excluídas"
      } com sucesso.${
        preservadas > 0
          ? ` ${preservadas} preservada(s) por já possuírem pagamento/análise.`
          : ""
      }`,
    });
  }

  const allVisibleSelected =
    alunosFiltradosModal.length > 0 &&
    alunosFiltradosModal.every((a) => selectedAlunoIds.includes(a.id));

  const qtdMesesPreview = Math.min(
    24,
    Math.max(1, Math.floor(Number(quantidadeMeses) || 1))
  );
  const mesFinalPreview = addMonthsToYearMonth(
    mesReferencia,
    qtdMesesPreview - 1
  );
  const regrasAtivasCount = regrasRecorrencia.filter((r) => r.ativa).length;

  return (
    <div className="space-y-6">
      {/* Cabeçalho e Abas ("Parcelas Lançadas" vs "Cobranças Automáticas") */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            Parcelas e Cobranças
          </h2>
          <p className="text-sm text-slate-500">
            Lance cobranças avulsas, carnês por período ou configure cobranças
            automáticas mensais.
          </p>
        </div>

        {activeTab === "lancadas" && (
          <Dialog
            open={createOpen}
            onOpenChange={(open) => {
              setCreateOpen(open);
              setCreateError(null);
            }}
          >
            <DialogTrigger asChild>
              <Button disabled={alunosAtivos.length === 0}>
                <PlusCircle className="h-4 w-4" />
                Lançar Cobrança / Carnê
              </Button>
            </DialogTrigger>

            <DialogContent className="sm:max-w-2xl">
              <DialogHeader>
                <DialogTitle>
                  Lançar Parcelas (Avulso, Lote ou Carnê por Período)
                </DialogTitle>
                <DialogDescription>
                  Defina os dados da cobrança, o período de meses e marque os
                  alunos. Alunos com saldo positivo terão abatimento automático.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleCreateSubmit} className="space-y-4 pt-1">
                {createError && (
                  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{createError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="mes-ref">Mês Inicial *</Label>
                    <Input
                      id="mes-ref"
                      type="month"
                      value={mesReferencia}
                      onChange={(e) => handleMesChange(e.target.value)}
                      required
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="vencimento">1º Vencimento *</Label>
                    <Input
                      id="vencimento"
                      type="date"
                      value={dataVencimento}
                      onChange={(e) => setDataVencimento(e.target.value)}
                      required
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="qtd-meses">Repetir (Meses) *</Label>
                    <Input
                      id="qtd-meses"
                      type="number"
                      min={1}
                      max={24}
                      value={quantidadeMeses}
                      onChange={(e) => setQuantidadeMeses(e.target.value)}
                      required
                    />
                  </div>
                </div>

                {qtdMesesPreview > 1 && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900">
                    <strong>Modo Carnê:</strong> serão criadas{" "}
                    <strong>{qtdMesesPreview} parcelas</strong> por aluno (de{" "}
                    <strong>{formatMesReferencia(mesReferencia)}</strong> até{" "}
                    <strong>{formatMesReferencia(mesFinalPreview)}</strong>),
                    mantendo o mesmo dia de vencimento.
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="flex flex-col gap-1.5 sm:col-span-2">
                    <Label htmlFor="descricao">Descrição da Cobrança *</Label>
                    <Input
                      id="descricao"
                      placeholder="Ex.: Mensalidade Dezembro/2026"
                      value={descricao}
                      onChange={(e) => {
                        setDescricao(e.target.value);
                        setDescricaoEditadaManualmente(true);
                      }}
                      required
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="valor">Valor (R$) *</Label>
                    <Input
                      id="valor"
                      placeholder="100,00"
                      inputMode="decimal"
                      value={valorStr}
                      onChange={(e) => setValorStr(e.target.value)}
                      required
                    />
                  </div>
                </div>

                {/* Seleção de Alunos */}
                <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        Selecionar Alunos ({selectedAlunoIds.length} de{" "}
                        {alunosAtivos.length})
                      </p>
                      <p className="text-xs text-slate-500">
                        Filtre por turma ou marque individualmente quem entrará
                        no lote.
                      </p>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleSelectAllFiltered}
                      disabled={alunosFiltradosModal.length === 0}
                    >
                      {allVisibleSelected ? (
                        <>
                          <Square className="h-3.5 w-3.5" />
                          Desmarcar Visíveis
                        </>
                      ) : (
                        <>
                          <CheckSquare className="h-3.5 w-3.5 text-emerald-700" />
                          Selecionar Todos
                        </>
                      )}
                    </Button>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <div className="relative flex-1">
                      <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <Input
                        placeholder="Buscar aluno por nome..."
                        value={buscaAlunoModal}
                        onChange={(e) => setBuscaAlunoModal(e.target.value)}
                        className="bg-white pl-9"
                      />
                    </div>

                    <select
                      value={turmaModalFiltro}
                      onChange={(e) => setTurmaModalFiltro(e.target.value)}
                      className="h-9 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    >
                      <option value="todas">Todas as turmas</option>
                      {turmasDisponiveis.map((turma) => (
                        <option key={turma} value={turma}>
                          {turma}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-md border border-slate-200 bg-white">
                    {alunosFiltradosModal.length === 0 ? (
                      <div className="py-6 text-center text-xs text-slate-500">
                        Nenhum aluno ativo encontrado com esse filtro.
                      </div>
                    ) : (
                      alunosFiltradosModal.map((aluno) => {
                        const checked = selectedAlunoIds.includes(aluno.id);
                        const saldo = Number(aluno.saldo_credito ?? 0);

                        return (
                          <label
                            key={aluno.id}
                            className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2.5 text-sm transition-colors ${
                              checked ? "bg-emerald-50/70" : "hover:bg-slate-50"
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleAlunoSelection(aluno.id)}
                                className="h-4 w-4 rounded border-slate-300 accent-emerald-700"
                              />
                              <div className="min-w-0">
                                <p className="truncate font-medium text-slate-900">
                                  {aluno.nome_completo}
                                </p>
                                <p className="truncate text-xs text-slate-500">
                                  {aluno.matricula_ou_turma || "Sem turma"} •{" "}
                                  {aluno.email}
                                </p>
                              </div>
                            </div>

                            {saldo > 0 && (
                              <span
                                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800"
                                title="Este aluno possui crédito positivo que será abatido automaticamente desta parcela"
                              >
                                <Wallet className="h-3 w-3" />
                                Crédito {formatCurrencyBRL(saldo)}
                              </span>
                            )}
                          </label>
                        );
                      })
                    )}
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
                  <Button
                    type="submit"
                    disabled={createLoading || selectedAlunoIds.length === 0}
                  >
                    {createLoading
                      ? "Lançando..."
                      : qtdMesesPreview > 1
                      ? `Gerar ${
                          selectedAlunoIds.length * qtdMesesPreview
                        } Parcelas (Carnê)`
                      : selectedAlunoIds.length <= 1
                      ? "Lançar Parcela"
                      : `Lançar para ${selectedAlunoIds.length} Alunos`}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {/* Barra de Abas */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab("lancadas")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            activeTab === "lancadas"
              ? "border-emerald-700 text-emerald-800"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <Receipt className="h-4 w-4" />
          Parcelas Lançadas
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
            {initialParcelas.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("automaticas")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            activeTab === "automaticas"
              ? "border-emerald-700 text-emerald-800"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <CalendarClock className="h-4 w-4" />
          Cobranças Automáticas
          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-800">
            {regrasAtivasCount} ativa{regrasAtivasCount === 1 ? "" : "s"}
          </span>
        </button>
      </div>

      {activeTab === "automaticas" ? (
        <RegrasRecorrenciaPanel
          regras={regrasRecorrencia}
          turmasDisponiveis={turmasDisponiveis}
          migrationMissing={migrationMissing}
        />
      ) : (
        <>

      {/* Cards de Resumo */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Parcelas Pendentes</CardDescription>
            <CardTitle className="text-2xl text-amber-600">
              {resumo.pendentes}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Parcelas Atrasadas</CardDescription>
            <CardTitle className="text-2xl text-red-600">
              {resumo.atrasadas}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Parcelas Pagas</CardDescription>
            <CardTitle className="text-2xl text-emerald-700">
              {resumo.pagas}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total em Aberto (Filtro)</CardDescription>
            <CardTitle className="text-2xl text-slate-900">
              {formatCurrencyBRL(resumo.valorPendenteTotal)}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Banner de Feedback */}
      {feedbackBanner && (
        <div
          className={`flex items-center justify-between rounded-lg border p-3 text-sm ${
            feedbackBanner.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackBanner.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedbackBanner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-xs underline"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Filtros e Tabela de Parcelas */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Buscar por aluno, descrição ou turma..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={mesFiltro}
                onChange={(e) => setMesFiltro(e.target.value)}
                className="h-9 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="todos">Todos os meses</option>
                {mesesDisponiveis.map((mes) => (
                  <option key={mes} value={mes}>
                    {formatMesReferencia(mes)}
                  </option>
                ))}
              </select>

              <select
                value={turmaFiltro}
                onChange={(e) => setTurmaFiltro(e.target.value)}
                className="h-9 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="todas">Todas as turmas</option>
                {turmasDisponiveis.map((turma) => (
                  <option key={turma} value={turma}>
                    {turma}
                  </option>
                ))}
              </select>

              <select
                value={situacaoFiltro}
                onChange={(e) =>
                  setSituacaoFiltro(
                    e.target.value as
                      | "todas"
                      | "pendente"
                      | "atrasado"
                      | "pago"
                  )
                }
                className="h-9 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="todas">Todas as situações</option>
                <option value="pendente">Pendentes</option>
                <option value="atrasado">Atrasadas</option>
                <option value="pago">Pagas</option>
              </select>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {/* Barra Contextual de Ação em Massa (Bulk Actions Toolbar) */}
          {selectedParcelaIds.length > 0 && (
            <div className="mb-4 flex flex-col justify-between gap-2 rounded-lg border border-red-200 bg-red-50/80 px-4 py-2.5 text-sm sm:flex-row sm:items-center">
              <span className="font-medium text-red-900">
                {selectedParcelaIds.length}{" "}
                {selectedParcelaIds.length === 1
                  ? "parcela selecionada"
                  : "parcelas selecionadas"}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedParcelaIds([])}
                >
                  Limpar Seleção
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => setBulkDeleteOpen(true)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Excluir Selecionadas ({selectedParcelaIds.length})
                </Button>
              </div>
            </div>
          )}

          {parcelasFiltradas.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 py-12 text-center text-sm text-slate-500">
              {initialParcelas.length === 0
                ? 'Nenhuma parcela lançada ainda. Clique em "Lançar Cobrança / Carnê" para começar.'
                : "Nenhuma parcela encontrada para os filtros selecionados."}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                    <th className="w-10 py-3 pr-2">
                      <input
                        type="checkbox"
                        checked={allFilteredEligibleSelected}
                        onChange={toggleSelectAllFilteredParcelas}
                        disabled={parcelasFiltradasElegiveis.length === 0}
                        title="Selecionar todas as parcelas sem movimentação do filtro atual"
                        className="h-4 w-4 rounded border-slate-300 accent-emerald-700"
                      />
                    </th>
                    <th className="py-3 pr-4">Aluno</th>
                    <th className="px-4 py-3">Cobrança / Mês</th>
                    <th className="px-4 py-3">Vencimento</th>
                    <th className="px-4 py-3">Valores</th>
                    <th className="px-4 py-3">Situação</th>
                    <th className="py-3 pl-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {parcelasFiltradas.map((parcela) => {
                    const podeEditarOuExcluir =
                      isParcelaElegivelExclusao(parcela);
                    const isSelected = selectedParcelaIds.includes(parcela.id);

                    return (
                      <tr
                        key={parcela.id}
                        className={
                          isSelected
                            ? "bg-red-50/40 hover:bg-red-50/70"
                            : "hover:bg-slate-50/80"
                        }
                      >
                        <td className="py-3 pr-2">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={!podeEditarOuExcluir}
                            onChange={() => toggleParcelaSelection(parcela.id)}
                            title={
                              podeEditarOuExcluir
                                ? "Selecionar para exclusão em massa"
                                : "Parcela com movimentação está protegida"
                            }
                            className="h-4 w-4 rounded border-slate-300 accent-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
                          />
                        </td>
                        <td className="py-3 pr-4">
                          <div className="font-medium text-slate-900">
                            {parcela.aluno_nome}
                          </div>
                          <div className="text-xs text-slate-500">
                            {parcela.aluno_turma || parcela.aluno_email}
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-800">
                            {parcela.descricao}
                          </div>
                          <div className="text-xs text-slate-500">
                            Ref.: {formatMesReferencia(parcela.mes_referencia)}
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                          <span className="inline-flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-slate-400" />
                            {formatDateBR(parcela.data_vencimento)}
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3">
                          <div className="font-medium text-slate-900">
                            {formatCurrencyBRL(parcela.valor_original)}
                          </div>
                          {Number(parcela.valor_pago_acumulado) > 0 && (
                            <div className="text-xs text-slate-500">
                              Pago:{" "}
                              <span className="text-emerald-700 font-medium">
                                {formatCurrencyBRL(
                                  parcela.valor_pago_acumulado
                                )}
                              </span>
                              {Number(parcela.valor_pendente) > 0 && (
                                <>
                                  {" "}
                                  • Restam:{" "}
                                  <span className="text-amber-700 font-medium">
                                    {formatCurrencyBRL(parcela.valor_pendente)}
                                  </span>
                                </>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-4 py-3">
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
                        </td>

                        <td className="whitespace-nowrap py-3 pl-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => openEditModal(parcela)}
                              disabled={!podeEditarOuExcluir}
                              title={
                                podeEditarOuExcluir
                                  ? "Editar descrição, valor ou vencimento"
                                  : "Parcela com movimentação não pode ser editada"
                              }
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Editar
                            </Button>

                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => openDeleteModal(parcela)}
                              disabled={!podeEditarOuExcluir}
                              title={
                                podeEditarOuExcluir
                                  ? parcela.lote_id
                                    ? "Excluir parcela ou carnê/lote"
                                    : "Excluir parcela"
                                  : "Parcela com movimentação não pode ser excluída"
                              }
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

      {/* Modal de Edição de Parcela (Regra 1A) */}
      <Dialog
        open={!!editingParcela}
        onOpenChange={(open) => !open && setEditingParcela(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar Parcela</DialogTitle>
            <DialogDescription>
              Alterando cobrança de{" "}
              <strong>{editingParcela?.aluno_nome}</strong> (permitido pois
              ainda não possui movimentação).
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleEditSubmit} className="space-y-4 pt-1">
            {editError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-desc">Descrição *</Label>
              <Input
                id="edit-desc"
                value={editDescricao}
                onChange={(e) => setEditDescricao(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="edit-mes">Mês de Referência *</Label>
                <Input
                  id="edit-mes"
                  type="month"
                  value={editMesRef}
                  onChange={(e) => setEditMesRef(e.target.value)}
                  required
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="edit-venc">Data de Vencimento *</Label>
                <Input
                  id="edit-venc"
                  type="date"
                  value={editVencimento}
                  onChange={(e) => setEditVencimento(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-valor">Valor (R$) *</Label>
              <Input
                id="edit-valor"
                inputMode="decimal"
                value={editValorStr}
                onChange={(e) => setEditValorStr(e.target.value)}
                required
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingParcela(null)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={editLoading}>
                {editLoading ? "Salvando..." : "Salvar Alterações"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal de Confirmação de Exclusão (Individual ou Escopo de Carnê/Lote) */}
      <Dialog
        open={!!deletingParcela}
        onOpenChange={(open) => !open && setDeletingParcela(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {deletingParcela?.lote_id &&
              loteDeleteInfo &&
              loteDeleteInfo.totalLote > 1
                ? "Excluir Parcela ou Carnê / Lote"
                : "Excluir Parcela"}
            </DialogTitle>
            <DialogDescription>
              Cobrança: <strong>{deletingParcela?.descricao}</strong> —{" "}
              <strong>{deletingParcela?.aluno_nome}</strong> (
              {deletingParcela
                ? formatCurrencyBRL(deletingParcela.valor_original)
                : ""}
              ).
            </DialogDescription>
          </DialogHeader>

          {deletingParcela?.lote_id &&
            loteDeleteInfo &&
            loteDeleteInfo.totalLote > 1 && (
              <div className="space-y-2.5 pt-1 text-sm">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Escolha o escopo da exclusão:
                </p>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 p-3 hover:bg-slate-50">
                  <input
                    type="radio"
                    name="delete-scope"
                    checked={deleteScope === "unica"}
                    onChange={() => setDeleteScope("unica")}
                    className="mt-0.5 accent-emerald-700"
                  />
                  <div>
                    <p className="font-medium text-slate-900">
                      Apenas esta parcela
                    </p>
                    <p className="text-xs text-slate-500">
                      Remove somente esta cobrança individual.
                    </p>
                  </div>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 p-3 hover:bg-slate-50">
                  <input
                    type="radio"
                    name="delete-scope"
                    checked={deleteScope === "a_partir_mes"}
                    onChange={() => setDeleteScope("a_partir_mes")}
                    className="mt-0.5 accent-emerald-700"
                  />
                  <div className="flex-1 space-y-2">
                    <div>
                      <p className="font-medium text-slate-900">
                        Este carnê/lote a partir de um mês específico
                      </p>
                      <p className="text-xs text-slate-500">
                        Ideal para corrigir a data final de um carnê (mantém os
                        meses anteriores).
                      </p>
                    </div>

                    {deleteScope === "a_partir_mes" && (
                      <div className="space-y-1.5">
                        <select
                          value={deleteMesCorte}
                          onChange={(e) => setDeleteMesCorte(e.target.value)}
                          className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        >
                          {loteDeleteInfo.mesesDoLote.map((mes) => (
                            <option key={mes} value={mes}>
                              A partir de {formatMesReferencia(mes)} (inclusive)
                            </option>
                          ))}
                        </select>
                        <p className="text-xs text-red-700">
                          Serão excluídas{" "}
                          <strong>{loteDeleteInfo.elegiveisCorte}</strong>{" "}
                          parcela(s) sem movimentação
                          {loteDeleteInfo.preservadasCorte > 0
                            ? ` (${loteDeleteInfo.preservadasCorte} já paga(s)/em análise serão preservadas).`
                            : "."}
                        </p>
                      </div>
                    )}
                  </div>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 p-3 hover:bg-slate-50">
                  <input
                    type="radio"
                    name="delete-scope"
                    checked={deleteScope === "lote_inteiro"}
                    onChange={() => setDeleteScope("lote_inteiro")}
                    className="mt-0.5 accent-emerald-700"
                  />
                  <div>
                    <p className="font-medium text-slate-900">
                      Todo o carnê/lote ({loteDeleteInfo.elegiveisInteiro}{" "}
                      parcelas sem movimentação)
                    </p>
                    <p className="text-xs text-slate-500">
                      {loteDeleteInfo.preservadasInteiro > 0
                        ? `${loteDeleteInfo.preservadasInteiro} parcela(s) já paga(s)/em análise serão preservadas automaticamente.`
                        : "Remove todas as parcelas criadas neste mesmo lançamento."}
                    </p>
                  </div>
                </label>
              </div>
            )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeletingParcela(null)}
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
              {deleteLoading
                ? "Excluindo..."
                : deleteScope === "unica"
                ? "Confirmar Exclusão"
                : deleteScope === "a_partir_mes"
                ? `Excluir a partir de ${formatMesReferencia(deleteMesCorte)}`
                : "Excluir Lote / Carnê Inteiro"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal de Confirmação de Exclusão em Massa (Seleção Múltipla) */}
      <Dialog
        open={bulkDeleteOpen}
        onOpenChange={(open) => !open && setBulkDeleteOpen(false)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir Parcelas Selecionadas</DialogTitle>
            <DialogDescription>
              Tem certeza que deseja excluir{" "}
              <strong>{selectedParcelaIds.length}</strong>{" "}
              {selectedParcelaIds.length === 1 ? "parcela" : "parcelas"}? Apenas
              parcelas sem pagamento ou comprovante em análise serão removidas,
              e a operação será registrada na auditoria.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setBulkDeleteOpen(false)}
              disabled={bulkDeleteLoading}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmBulkDelete}
              disabled={bulkDeleteLoading}
            >
              {bulkDeleteLoading
                ? "Excluindo..."
                : `Confirmar Exclusão (${selectedParcelaIds.length})`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
        </>
      )}
    </div>
  );
}
