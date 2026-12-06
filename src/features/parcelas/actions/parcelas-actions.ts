"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export interface ParcelaActionResult<T = undefined> {
  success: boolean;
  error?: string;
  data?: T;
}

export interface LancamentoResumo {
  criadas: number;
  ignoradasDuplicadas: number;
  abatidasPorSaldo: number;
  quitadasPorSaldo: number;
  loteId: string | null;
}

/**
 * Garante que quem chama a ação é um Tesoureiro (admin) ativo.
 */
async function requireAdmin(): Promise<
  { ok: true; adminId: string } | { ok: false; error: string }
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }

  const { data: perfil } = await supabase
    .from("perfis")
    .select("role, ativo")
    .eq("id", user.id)
    .single();

  if (!perfil || perfil.role !== "admin" || !perfil.ativo) {
    return {
      ok: false,
      error: "Acesso negado: apenas o Tesoureiro pode realizar esta operação.",
    };
  }

  return { ok: true, adminId: user.id };
}

/**
 * 1. Lança parcelas individualmente ou em lote (Item 2.2):
 * - Regra 2A: permite múltiplas cobranças no mesmo mês, bloqueando apenas duplicata
 *   exata (aluno_id + mes_referencia + descricao, case-insensitive).
 * - Insere via cliente autenticado para o trigger `parcelas_aplicar_saldo` receber
 *   o `auth.uid()` real do Tesoureiro e abater automaticamente `saldo_credito > 0`.
 * - Registra log de auditoria `LANCAMENTO_LOTE` ou `LANCAMENTO_PARCELA`.
 */
export async function lancarParcelasAction(input: {
  descricao: string;
  mesReferencia: string;
  valorOriginal: number;
  dataVencimento: string;
  alunoIds: string[];
}): Promise<ParcelaActionResult<LancamentoResumo>> {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) {
    return { success: false, error: authCheck.error };
  }

  const descricao = input.descricao.trim();
  const mesReferencia = input.mesReferencia.trim();
  const valorOriginal = Math.round(Number(input.valorOriginal) * 100) / 100;
  const dataVencimento = input.dataVencimento.trim();
  const uniqueAlunoIds = Array.from(new Set(input.alunoIds.filter(Boolean)));

  if (descricao.length < 3 || descricao.length > 120) {
    return {
      success: false,
      error: "Informe uma descrição entre 3 e 120 caracteres.",
    };
  }

  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mesReferencia)) {
    return {
      success: false,
      error: "Mês de referência inválido. Use o formato AAAA-MM.",
    };
  }

  if (!Number.isFinite(valorOriginal) || valorOriginal <= 0) {
    return {
      success: false,
      error: "O valor da parcela deve ser maior que zero.",
    };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dataVencimento)) {
    return {
      success: false,
      error: "Informe uma data de vencimento válida.",
    };
  }

  if (uniqueAlunoIds.length === 0) {
    return {
      success: false,
      error: "Selecione pelo menos 1 aluno para lançar a cobrança.",
    };
  }

  const supabase = await createClient();

  // Regra 2A: verifica duplicatas exatas (mesmo aluno + mesmo mês + mesma descrição)
  const { data: existentes, error: checkError } = await supabase
    .from("parcelas")
    .select("aluno_id, descricao")
    .in("aluno_id", uniqueAlunoIds)
    .eq("mes_referencia", mesReferencia);

  if (checkError) {
    return {
      success: false,
      error: "Não foi possível verificar parcelas existentes. Tente novamente.",
    };
  }

  const descricaoNorm = descricao.toLowerCase();
  const alunosComDuplicata = new Set(
    (existentes ?? [])
      .filter((p) => p.descricao.trim().toLowerCase() === descricaoNorm)
      .map((p) => p.aluno_id)
  );

  const alunosParaCriar = uniqueAlunoIds.filter(
    (id) => !alunosComDuplicata.has(id)
  );

  if (alunosParaCriar.length === 0) {
    return {
      success: false,
      error:
        "Todos os alunos selecionados já possuem uma parcela idêntica para este mês e descrição.",
    };
  }

  const loteId = alunosParaCriar.length > 1 ? crypto.randomUUID() : null;

  const rows = alunosParaCriar.map((alunoId) => ({
    aluno_id: alunoId,
    descricao,
    mes_referencia: mesReferencia,
    valor_original: valorOriginal,
    data_vencimento: dataVencimento,
    lote_id: loteId,
    criado_por: authCheck.adminId,
  }));

  const { data: inseridas, error: insertError } = await supabase
    .from("parcelas")
    .insert(rows)
    .select("id");

  if (insertError || !inseridas) {
    return {
      success: false,
      error: `Erro ao lançar parcelas: ${
        insertError?.message ?? "tente novamente."
      }`,
    };
  }

  // Consulta o estado pós-trigger para informar quantas já abateram saldo automático
  const insertedIds = inseridas.map((row) => row.id);
  const { data: posTrigger } = await supabase
    .from("parcelas")
    .select("id, status, valor_pago_acumulado")
    .in("id", insertedIds);

  const abatidasPorSaldo = (posTrigger ?? []).filter(
    (p) => Number(p.valor_pago_acumulado) > 0
  ).length;
  const quitadasPorSaldo = (posTrigger ?? []).filter(
    (p) => p.status === "pago"
  ).length;

  const adminClient = createAdminClient();
  await adminClient.from("logs_auditoria").insert({
    ator_id: authCheck.adminId,
    acao: loteId ? "LANCAMENTO_LOTE" : "LANCAMENTO_PARCELA",
    entidade_afetada: "parcelas",
    entidade_id: loteId ?? insertedIds[0] ?? null,
    detalhes_json: {
      descricao,
      mes_referencia: mesReferencia,
      valor_original: valorOriginal,
      data_vencimento: dataVencimento,
      quantidade_criada: inseridas.length,
      ignoradas_duplicadas: alunosComDuplicata.size,
      abatidas_por_saldo: abatidasPorSaldo,
      quitadas_por_saldo: quitadasPorSaldo,
      lote_id: loteId,
    },
  });

  revalidatePath("/admin/parcelas");
  revalidatePath("/admin/alunos");
  revalidatePath("/admin");

  return {
    success: true,
    data: {
      criadas: inseridas.length,
      ignoradasDuplicadas: alunosComDuplicata.size,
      abatidasPorSaldo,
      quitadasPorSaldo,
      loteId,
    },
  };
}

/**
 * 2. Edita uma parcela que ainda não possui movimentação (Regra 1A aprovada):
 * - Só permite alterar quando valor_pago_acumulado == 0, qtd_alocacoes == 0 e
 *   sem pagamento aguardando aprovação.
 * - Valida duplicata exata (Regra 2A) se mudou descrição ou mês.
 * - Registra `EDICAO_PARCELA` em `logs_auditoria`.
 */
export async function editarParcelaAction(input: {
  parcelaId: string;
  descricao: string;
  mesReferencia: string;
  valorOriginal: number;
  dataVencimento: string;
}): Promise<ParcelaActionResult> {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) {
    return { success: false, error: authCheck.error };
  }

  const descricao = input.descricao.trim();
  const mesReferencia = input.mesReferencia.trim();
  const valorOriginal = Math.round(Number(input.valorOriginal) * 100) / 100;
  const dataVencimento = input.dataVencimento.trim();

  if (descricao.length < 3 || descricao.length > 120) {
    return {
      success: false,
      error: "Informe uma descrição entre 3 e 120 caracteres.",
    };
  }

  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mesReferencia)) {
    return {
      success: false,
      error: "Mês de referência inválido. Use o formato AAAA-MM.",
    };
  }

  if (!Number.isFinite(valorOriginal) || valorOriginal <= 0) {
    return {
      success: false,
      error: "O valor da parcela deve ser maior que zero.",
    };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dataVencimento)) {
    return {
      success: false,
      error: "Informe uma data de vencimento válida.",
    };
  }

  const supabase = await createClient();

  const { data: parcelaAtual, error: fetchError } = await supabase
    .from("vw_parcelas_situacao")
    .select(
      "id, aluno_id, descricao, mes_referencia, valor_original, valor_pago_acumulado, data_vencimento, qtd_alocacoes, tem_pagamento_em_analise"
    )
    .eq("id", input.parcelaId)
    .single();

  if (fetchError || !parcelaAtual) {
    return { success: false, error: "Parcela não encontrada." };
  }

  if (
    Number(parcelaAtual.valor_pago_acumulado) > 0 ||
    Number(parcelaAtual.qtd_alocacoes) > 0 ||
    parcelaAtual.tem_pagamento_em_analise
  ) {
    return {
      success: false,
      error:
        "Esta parcela já possui pagamento ou comprovante em análise e não pode ser editada.",
    };
  }

  // Verifica duplicata exata (Regra 2A)
  const { data: outrasMesmoMes } = await supabase
    .from("parcelas")
    .select("id, descricao")
    .eq("aluno_id", parcelaAtual.aluno_id)
    .eq("mes_referencia", mesReferencia)
    .neq("id", input.parcelaId);

  const duplicada = (outrasMesmoMes ?? []).some(
    (p) => p.descricao.trim().toLowerCase() === descricao.toLowerCase()
  );

  if (duplicada) {
    return {
      success: false,
      error:
        "Este aluno já possui outra parcela com a mesma descrição neste mês de referência.",
    };
  }

  const { error: updateError } = await supabase
    .from("parcelas")
    .update({
      descricao,
      mes_referencia: mesReferencia,
      valor_original: valorOriginal,
      data_vencimento: dataVencimento,
    })
    .eq("id", input.parcelaId);

  if (updateError) {
    return {
      success: false,
      error: `Erro ao atualizar parcela: ${updateError.message}`,
    };
  }

  const adminClient = createAdminClient();
  await adminClient.from("logs_auditoria").insert({
    ator_id: authCheck.adminId,
    acao: "EDICAO_PARCELA",
    entidade_afetada: "parcelas",
    entidade_id: input.parcelaId,
    detalhes_json: {
      aluno_id: parcelaAtual.aluno_id,
      antes: {
        descricao: parcelaAtual.descricao,
        mes_referencia: parcelaAtual.mes_referencia,
        valor_original: Number(parcelaAtual.valor_original),
        data_vencimento: parcelaAtual.data_vencimento,
      },
      depois: {
        descricao,
        mes_referencia: mesReferencia,
        valor_original: valorOriginal,
        data_vencimento: dataVencimento,
      },
    },
  });

  revalidatePath("/admin/parcelas");
  revalidatePath("/admin");

  return { success: true };
}

/**
 * 3. Exclui uma parcela sem movimentação (Regra 1A aprovada):
 * - Só permite excluir quando valor_pago_acumulado == 0, qtd_alocacoes == 0 e
 *   sem pagamento aguardando aprovação.
 * - Registra `EXCLUSAO_PARCELA` em `logs_auditoria`.
 */
export async function excluirParcelaAction(
  parcelaId: string
): Promise<ParcelaActionResult> {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) {
    return { success: false, error: authCheck.error };
  }

  const supabase = await createClient();

  const { data: parcelaAtual, error: fetchError } = await supabase
    .from("vw_parcelas_situacao")
    .select(
      "id, aluno_id, descricao, mes_referencia, valor_original, valor_pago_acumulado, data_vencimento, qtd_alocacoes, tem_pagamento_em_analise"
    )
    .eq("id", parcelaId)
    .single();

  if (fetchError || !parcelaAtual) {
    return { success: false, error: "Parcela não encontrada." };
  }

  if (
    Number(parcelaAtual.valor_pago_acumulado) > 0 ||
    Number(parcelaAtual.qtd_alocacoes) > 0 ||
    parcelaAtual.tem_pagamento_em_analise
  ) {
    return {
      success: false,
      error:
        "Esta parcela já possui pagamento ou comprovante em análise e não pode ser excluída.",
    };
  }

  const { error: deleteError } = await supabase
    .from("parcelas")
    .delete()
    .eq("id", parcelaId);

  if (deleteError) {
    return {
      success: false,
      error:
        "Não foi possível excluir esta parcela (ela pode estar vinculada a um histórico de pagamento).",
    };
  }

  const adminClient = createAdminClient();
  await adminClient.from("logs_auditoria").insert({
    ator_id: authCheck.adminId,
    acao: "EXCLUSAO_PARCELA",
    entidade_afetada: "parcelas",
    entidade_id: parcelaId,
    detalhes_json: {
      aluno_id: parcelaAtual.aluno_id,
      descricao: parcelaAtual.descricao,
      mes_referencia: parcelaAtual.mes_referencia,
      valor_original: Number(parcelaAtual.valor_original),
      data_vencimento: parcelaAtual.data_vencimento,
    },
  });

  revalidatePath("/admin/parcelas");
  revalidatePath("/admin");

  return { success: true };
}
