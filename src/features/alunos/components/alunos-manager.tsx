"use client";

import { useMemo, useState } from "react";
import {
  UserPlus,
  KeyRound,
  Pencil,
  Search,
  UserCheck,
  UserX,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import {
  cadastrarAlunoAction,
  editarAlunoAction,
  resetarSenhaProvisoriaAction,
  alternarStatusAlunoAction,
  type CredenciaisGeradas,
} from "@/features/alunos/actions/alunos-actions";
import { formatCPF } from "@/features/alunos/validations/aluno";
import { CredenciaisWhatsappDialog } from "@/features/alunos/components/credenciais-whatsapp-dialog";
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

export interface AlunoRow {
  id: string;
  nome_completo: string;
  cpf: string | null;
  email: string;
  matricula_ou_turma: string | null;
  precisa_trocar_senha: boolean;
  saldo_credito: number;
  ativo: boolean;
  created_at: string;
}

interface AlunosManagerProps {
  initialAlunos: AlunoRow[];
}

export function AlunosManager({ initialAlunos }: AlunosManagerProps) {
  // Filtros de busca
  const [searchTerm, setSearchTerm] = useState("");
  const [turmaFiltro, setTurmaFiltro] = useState("todas");
  const [statusFiltro, setStatusFiltro] = useState<"ativos" | "inativos" | "todos">("ativos");

  // Estado do Modal de Novo Aluno
  const [createOpen, setCreateOpen] = useState(false);
  const [nomeCompleto, setNomeCompleto] = useState("");
  const [cpf, setCpf] = useState("");
  const [email, setEmail] = useState("");
  const [matriculaOuTurma, setMatriculaOuTurma] = useState("");
  const [createLoading, setCreateLoading] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Estado do Modal de Editar Aluno (Decisão 2A)
  const [editingAluno, setEditingAluno] = useState<AlunoRow | null>(null);
  const [editNome, setEditNome] = useState("");
  const [editCpf, setEditCpf] = useState("");
  const [editTurma, setEditTurma] = useState("");
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Estado de Reset de Senha / Ativar-Desativar e Feedback
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Modal de Credenciais p/ WhatsApp (exibido após criar ou resetar senha)
  const [credenciaisAtivas, setCredenciaisAtivas] =
    useState<CredenciaisGeradas | null>(null);

  // Lista única de turmas para o filtro
  const turmasDisponiveis = useMemo(() => {
    const set = new Set<string>();
    initialAlunos.forEach((a) => {
      if (a.matricula_ou_turma?.trim()) {
        set.add(a.matricula_ou_turma.trim());
      }
    });
    return Array.from(set).sort();
  }, [initialAlunos]);

  // Alunos filtrados
  const alunosFiltrados = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return initialAlunos.filter((aluno) => {
      if (statusFiltro === "ativos" && !aluno.ativo) return false;
      if (statusFiltro === "inativos" && aluno.ativo) return false;

      if (
        turmaFiltro !== "todas" &&
        (aluno.matricula_ou_turma?.trim() ?? "") !== turmaFiltro
      ) {
        return false;
      }

      if (!query) return true;

      const matchNome = aluno.nome_completo.toLowerCase().includes(query);
      const matchEmail = aluno.email.toLowerCase().includes(query);
      const matchCpf = (aluno.cpf ?? "").includes(query.replace(/\D/g, ""));
      const matchTurma = (aluno.matricula_ou_turma ?? "")
        .toLowerCase()
        .includes(query);

      return matchNome || matchEmail || matchCpf || matchTurma;
    });
  }, [initialAlunos, searchTerm, turmaFiltro, statusFiltro]);

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setCreateLoading(true);

    const result = await cadastrarAlunoAction({
      nomeCompleto,
      cpf,
      email,
      matriculaOuTurma,
    });

    setCreateLoading(false);

    if (!result.success || !result.data) {
      setCreateError(result.error ?? "Erro ao cadastrar aluno.");
      return;
    }

    // Limpa e fecha modal de criação, abrindo imediatamente o card de WhatsApp
    setNomeCompleto("");
    setCpf("");
    setEmail("");
    setMatriculaOuTurma("");
    setCreateOpen(false);
    setCredenciaisAtivas(result.data);
  }

  function openEditModal(aluno: AlunoRow) {
    setEditingAluno(aluno);
    setEditNome(aluno.nome_completo);
    setEditCpf(formatCPF(aluno.cpf ?? ""));
    setEditTurma(aluno.matricula_ou_turma ?? "");
    setEditError(null);
  }

  async function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingAluno) return;

    setEditError(null);
    setEditLoading(true);

    const result = await editarAlunoAction({
      alunoId: editingAluno.id,
      nomeCompleto: editNome,
      cpf: editCpf,
      matriculaOuTurma: editTurma,
    });

    setEditLoading(false);

    if (!result.success) {
      setEditError(result.error ?? "Erro ao salvar alterações.");
      return;
    }

    setEditingAluno(null);
    setFeedbackBanner({
      type: "success",
      message: `Dados de ${editNome} atualizados com sucesso.`,
    });
  }

  async function handleResetPassword(aluno: AlunoRow) {
    setFeedbackBanner(null);
    setActionLoadingId(aluno.id);

    const result = await resetarSenhaProvisoriaAction(aluno.id);
    setActionLoadingId(null);

    if (!result.success || !result.data) {
      setFeedbackBanner({
        type: "error",
        message:
          result.error ?? "Não foi possível resetar a senha provisória.",
      });
      return;
    }

    setCredenciaisAtivas(result.data);
  }

  async function handleToggleStatus(aluno: AlunoRow) {
    setFeedbackBanner(null);
    setActionLoadingId(aluno.id);

    const novoStatus = !aluno.ativo;
    const result = await alternarStatusAlunoAction({
      alunoId: aluno.id,
      novoStatusAtivo: novoStatus,
    });

    setActionLoadingId(null);

    if (!result.success) {
      setFeedbackBanner({
        type: "error",
        message: result.error ?? "Erro ao alterar status do aluno.",
      });
      return;
    }

    setFeedbackBanner({
      type: "success",
      message: novoStatus
        ? `Conta de ${aluno.nome_completo} reativada.`
        : `Conta de ${aluno.nome_completo} desativada.`,
    });
  }

  const totalAtivos = initialAlunos.filter((a) => a.ativo).length;
  const totalPrimeiroAcessoPendente = initialAlunos.filter(
    (a) => a.ativo && a.precisa_trocar_senha
  ).length;

  return (
    <div className="space-y-6">
      {/* Cabeçalho e botão de Novo Aluno */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            Gestão de Alunos
          </h2>
          <p className="text-sm text-slate-500">
            Cadastre membros da Atlética, gerencie turmas e gere senhas
            provisórias para envio via WhatsApp.
          </p>
        </div>

        <Dialog
          open={createOpen}
          onOpenChange={(open) => {
            setCreateOpen(open);
            setCreateError(null);
          }}
        >
          <DialogTrigger asChild>
            <Button>
              <UserPlus className="h-4 w-4" />
              Cadastrar Novo Aluno
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Pré-Cadastro Individual de Aluno</DialogTitle>
              <DialogDescription>
                O sistema criará o acesso imediatamente e gerará uma senha
                provisória pronta para copiar e enviar no WhatsApp.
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
                <Label htmlFor="nome">Nome Completo *</Label>
                <Input
                  id="nome"
                  placeholder="Ex.: Gabriel Ferreira Costa"
                  value={nomeCompleto}
                  onChange={(e) => setNomeCompleto(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="cpf">CPF *</Label>
                  <Input
                    id="cpf"
                    placeholder="000.000.000-00"
                    value={cpf}
                    onChange={(e) => setCpf(formatCPF(e.target.value))}
                    maxLength={14}
                    required
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="turma">Turma / Matrícula</Label>
                  <Input
                    id="turma"
                    placeholder="Ex.: Turma XXV / Med 2026"
                    value={matriculaOuTurma}
                    onChange={(e) => setMatriculaOuTurma(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="email-novo">E-mail do Aluno *</Label>
                <Input
                  id="email-novo"
                  type="email"
                  placeholder="aluno@exemplo.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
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
                  {createLoading
                    ? "Gerando acesso..."
                    : "Criar e Gerar Senha Provisória"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Resumo Rápido */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total de Alunos Ativos</CardDescription>
            <CardTitle className="text-2xl text-slate-900">
              {totalAtivos}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Aguardando 1º Acesso</CardDescription>
            <CardTitle className="text-2xl text-amber-600">
              {totalPrimeiroAcessoPendente}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Turmas Cadastradas</CardDescription>
            <CardTitle className="text-2xl text-emerald-700">
              {turmasDisponiveis.length}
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

      {/* Filtros e Tabela */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Buscar por nome, CPF, e-mail ou turma..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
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
                value={statusFiltro}
                onChange={(e) =>
                  setStatusFiltro(
                    e.target.value as "ativos" | "inativos" | "todos"
                  )
                }
                className="h-9 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="ativos">Apenas Ativos</option>
                <option value="inativos">Apenas Desativados</option>
                <option value="todos">Todos</option>
              </select>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {alunosFiltrados.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 py-12 text-center text-sm text-slate-500">
              Nenhum aluno encontrado para os filtros selecionados.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                    <th className="py-3 pr-4">Aluno</th>
                    <th className="px-4 py-3">CPF</th>
                    <th className="px-4 py-3">Turma / Matrícula</th>
                    <th className="px-4 py-3">Saldo</th>
                    <th className="px-4 py-3">Status de Acesso</th>
                    <th className="py-3 pl-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {alunosFiltrados.map((aluno) => {
                    const saldo = Number(aluno.saldo_credito ?? 0);
                    const isBusy = actionLoadingId === aluno.id;

                    return (
                      <tr
                        key={aluno.id}
                        className={
                          aluno.ativo ? "hover:bg-slate-50/80" : "bg-slate-50 opacity-60"
                        }
                      >
                        <td className="py-3 pr-4">
                          <div className="font-medium text-slate-900">
                            {aluno.nome_completo}
                          </div>
                          <div className="text-xs text-slate-500">
                            {aluno.email}
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-700">
                          {formatCPF(aluno.cpf)}
                        </td>

                        <td className="px-4 py-3 text-slate-700">
                          {aluno.matricula_ou_turma || "—"}
                        </td>

                        <td className="whitespace-nowrap px-4 py-3 font-medium">
                          <span
                            className={
                              saldo < 0
                                ? "text-red-600"
                                : saldo > 0
                                ? "text-emerald-700"
                                : "text-slate-600"
                            }
                          >
                            {saldo.toLocaleString("pt-BR", {
                              style: "currency",
                              currency: "BRL",
                            })}
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {!aluno.ativo ? (
                              <Badge variant="destructive">Desativado</Badge>
                            ) : aluno.precisa_trocar_senha ? (
                              <Badge variant="warning">Senha Provisória</Badge>
                            ) : (
                              <Badge variant="success">Ativo</Badge>
                            )}
                          </div>
                        </td>

                        <td className="whitespace-nowrap py-3 pl-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleResetPassword(aluno)}
                              disabled={isBusy || !aluno.ativo}
                              title="Gera uma nova senha provisória e exibe o botão de copiar para WhatsApp"
                            >
                              <KeyRound className="h-3.5 w-3.5 text-amber-600" />
                              Resetar Senha
                            </Button>

                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => openEditModal(aluno)}
                              disabled={isBusy}
                              title="Editar nome, CPF ou turma"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Editar
                            </Button>

                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleToggleStatus(aluno)}
                              disabled={isBusy}
                              title={
                                aluno.ativo
                                  ? "Desativar acesso do aluno"
                                  : "Reativar acesso do aluno"
                              }
                            >
                              {aluno.ativo ? (
                                <UserX className="h-3.5 w-3.5 text-red-600" />
                              ) : (
                                <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                              )}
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

      {/* Modal de Edição de Aluno (Decisão 2A) */}
      <Dialog
        open={!!editingAluno}
        onOpenChange={(open) => !open && setEditingAluno(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar Dados do Aluno</DialogTitle>
            <DialogDescription>
              Atualize o nome, CPF ou turma de{" "}
              <strong>{editingAluno?.email}</strong>.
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
              <Label htmlFor="edit-nome">Nome Completo *</Label>
              <Input
                id="edit-nome"
                value={editNome}
                onChange={(e) => setEditNome(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="edit-cpf">CPF *</Label>
                <Input
                  id="edit-cpf"
                  value={editCpf}
                  onChange={(e) => setEditCpf(formatCPF(e.target.value))}
                  maxLength={14}
                  required
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="edit-turma">Turma / Matrícula</Label>
                <Input
                  id="edit-turma"
                  value={editTurma}
                  onChange={(e) => setEditTurma(e.target.value)}
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingAluno(null)}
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

      {/* Modal de Credenciais para WhatsApp */}
      <CredenciaisWhatsappDialog
        credenciais={credenciaisAtivas}
        onClose={() => setCredenciaisAtivas(null)}
      />
    </div>
  );
}
