"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  addMonthsToYearMonth,
  buildDescricaoParaMes,
  buildDueDateForMes,
} from "@/features/parcelas/validations/parcela";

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
  mesesGerados: number;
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
 * 1. Lança parcelas individualmente, em lote ou em Carnê (1 a 24 meses) (Itens 2.2 e 2.4):
 * - Regra 2A: permite múltiplas cobranças no mesmo mês, bloqueando apenas duplicata
 *   exata (aluno_id + mes_referencia + descricao, case-insensitive).
 * - Insere via cliente autenticado para o trigger `parcelas_aplicar_saldo` receber
 *   o `auth.uid()` real do Tesoureiro e abater automaticamente `saldo_credito > 0`.
 * - Registra log de auditoria `LANCAMENTO_CARNE`, `LANCAMENTO_LOTE` ou `LANCAMENTO_PARCELA`.
 */
export async function lancarParcelasAction(input: {
  descricao: string;
  mesReferencia: string;
  valorOriginal: number;
  dataVencimento: string;
  alunoIds: string[];
  quantidadeMeses?: number;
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
  const quantidadeMeses = Math.floor(Number(input.quantidadeMeses ?? 1));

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

  if (quantidadeMeses < 1 || quantidadeMeses > 24) {
    return {
      success: false,
      error: "A quantidade de meses do carnê deve estar entre 1 e 24.",
    };
  }

  if (uniqueAlunoIds.length === 0) {
    return {
      success: false,
      error: "Selecione pelo menos 1 aluno para lançar a cobrança.",
    };
  }

  const diaVencimentoBase = Number(dataVencimento.slice(8, 10)) || 10;
  const mesesAlvo = Array.from({ length: quantidadeMeses }, (_, idx) =>
    addMonthsToYearMonth(mesReferencia, idx)
  );

  const supabase = await createClient();

  // Regra 2A: verifica duplicatas exatas em todos os meses do período de uma só vez
  const { data: existentes, error: checkError } = await supabase
    .from("parcelas")
    .select("aluno_id, mes_referencia, descricao")
    .in("aluno_id", uniqueAlunoIds)
    .in("mes_referencia", mesesAlvo);

  if (checkError) {
    return {
      success: false,
      error: "Não foi possível verificar parcelas existentes. Tente novamente.",
    };
  }

  const chavesExistentes = new Set(
    (existentes ?? []).map(
      (p) =>
        `${p.aluno_id}|${p.mes_referencia}|${p.descricao.trim().toLowerCase()}`
    )
  );

  const candidatos: {
    aluno_id: string;
    descricao: string;
    mes_referencia: string;
    valor_original: number;
    data_vencimento: string;
  }[] = [];

  let ignoradasDuplicadas = 0;

  for (let i = 0; i < mesesAlvo.length; i++) {
    const mesAtual = mesesAlvo[i];
    const descAtual = buildDescricaoParaMes(
      descricao,
      mesReferencia,
      mesAtual,
      quantidadeMeses
    );
    const vencAtual =
      i === 0
        ? dataVencimento
        : buildDueDateForMes(mesAtual, diaVencimentoBase);

    for (const alunoId of uniqueAlunoIds) {
      const chave = `${alunoId}|${mesAtual}|${descAtual.trim().toLowerCase()}`;
      if (chavesExistentes.has(chave)) {
        ignoradasDuplicadas += 1;
        continue;
      }
      candidatos.push({
        aluno_id: alunoId,
        descricao: descAtual,
        mes_referencia: mesAtual,
        valor_original: valorOriginal,
        data_vencimento: vencAtual,
      });
    }
  }

  if (candidatos.length === 0) {
    return {
      success: false,
      error:
        "Todas as parcelas deste lançamento já existem para os alunos e meses selecionados.",
    };
  }

  const loteId = candidatos.length > 1 ? crypto.randomUUID() : null;

  const rows = candidatos.map((c) => ({
    ...c,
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
  const acaoLog =
    quantidadeMeses > 1
      ? "LANCAMENTO_CARNE"
      : loteId
      ? "LANCAMENTO_LOTE"
      : "LANCAMENTO_PARCELA";

  await adminClient.from("logs_auditoria").insert({
    ator_id: authCheck.adminId,
    acao: acaoLog,
    entidade_afetada: "parcelas",
    entidade_id: loteId ?? insertedIds[0] ?? null,
    detalhes_json: {
      descricao_base: descricao,
      mes_inicio: mesReferencia,
      quantidade_meses: quantidadeMeses,
      valor_original: valorOriginal,
      data_vencimento_inicial: dataVencimento,
      quantidade_criada: inseridas.length,
      ignoradas_duplicadas: ignoradasDuplicadas,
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
      ignoradasDuplicadas,
      abatidasPorSaldo,
      quitadasPorSaldo,
      mesesGerados: quantidadeMeses,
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

export interface ExclusaoLoteResumo {
  excluidas: number;
  preservadas: number;
}

/**
 * 4. Exclui múltiplas parcelas selecionadas manualmente na tabela (Bulk Delete):
 * - Revalida no servidor via `vw_parcelas_situacao` que APENAS parcelas sem
 *   movimentação (valor_pago_acumulado == 0, qtd_alocacoes == 0, sem análise)
 *   sejam excluídas, preservando intactas as que já tiveram pagamento.
 */
export async function excluirParcelasSelecionadasAction(
  parcelaIds: string[]
): Promise<ParcelaActionResult<ExclusaoLoteResumo>> {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) {
    return { success: false, error: authCheck.error };
  }

  const uniqueIds = Array.from(new Set(parcelaIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return { success: false, error: "Selecione pelo menos 1 parcela para excluir." };
  }

  const supabase = await createClient();

  const { data: parcelas, error: fetchError } = await supabase
    .from("vw_parcelas_situacao")
    .select(
      "id, aluno_id, descricao, mes_referencia, valor_original, valor_pago_acumulado, qtd_alocacoes, tem_pagamento_em_analise"
    )
    .in("id", uniqueIds);

  if (fetchError || !parcelas) {
    return {
      success: false,
      error: "Não foi possível consultar as parcelas selecionadas.",
    };
  }

  const elegiveis = parcelas.filter(
    (p) =>
      Number(p.valor_pago_acumulado) === 0 &&
      Number(p.qtd_alocacoes) === 0 &&
      !p.tem_pagamento_em_analise
  );

  const preservadas = parcelas.length - elegiveis.length;

  if (elegiveis.length === 0) {
    return {
      success: false,
      error:
        "Nenhuma das parcelas selecionadas pode ser excluída (todas já possuem pagamento ou comprovante em análise).",
    };
  }

  const idsElegiveis = elegiveis.map((p) => p.id);

  const { error: deleteError } = await supabase
    .from("parcelas")
    .delete()
    .in("id", idsElegiveis);

  if (deleteError) {
    return {
      success: false,
      error: `Erro ao excluir parcelas selecionadas: ${deleteError.message}`,
    };
  }

  const adminClient = createAdminClient();
  await adminClient.from("logs_auditoria").insert({
    ator_id: authCheck.adminId,
    acao: "EXCLUSAO_PARCELAS_LOTE",
    entidade_afetada: "parcelas",
    entidade_id: null,
    detalhes_json: {
      criterio: "selecao_multipla",
      quantidade_excluida: idsElegiveis.length,
      quantidade_preservada: preservadas,
      parcela_ids: idsElegiveis,
    },
  });

  revalidatePath("/admin/parcelas");
  revalidatePath("/admin");

  return {
    success: true,
    data: { excluidas: idsElegiveis.length, preservadas },
  };
}

/**
 * 5. Exclui um Lote/Carnê inteiro ou a partir de um mês de corte (`mesCorte`):
 * - Ideal para corrigir data final errada de um carnê ou cancelar um lançamento em lote.
 * - Preserva automaticamente parcelas do lote que já tenham pagamento ou análise.
 */
export async function excluirLoteParcelasAction(input: {
  loteId: string;
  mesCorte?: string | null;
}): Promise<ParcelaActionResult<ExclusaoLoteResumo>> {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) {
    return { success: false, error: authCheck.error };
  }

  const loteId = input.loteId.trim();
  const mesCorte = input.mesCorte?.trim() || null;

  if (!loteId) {
    return { success: false, error: "Identificador de lote inválido." };
  }

  if (mesCorte && !/^\d{4}-(0[1-9]|1[0-2])$/.test(mesCorte)) {
    return { success: false, error: "Mês de corte inválido (use AAAA-MM)." };
  }

  const supabase = await createClient();

  let query = supabase
    .from("vw_parcelas_situacao")
    .select(
      "id, mes_referencia, valor_pago_acumulado, qtd_alocacoes, tem_pagamento_em_analise"
    )
    .eq("lote_id", loteId);

  if (mesCorte) {
    query = query.gte("mes_referencia", mesCorte);
  }

  const { data: parcelas, error: fetchError } = await query;

  if (fetchError || !parcelas || parcelas.length === 0) {
    return {
      success: false,
      error: "Nenhuma parcela encontrada para este lote/período.",
    };
  }

  const elegiveis = parcelas.filter(
    (p) =>
      Number(p.valor_pago_acumulado) === 0 &&
      Number(p.qtd_alocacoes) === 0 &&
      !p.tem_pagamento_em_analise
  );

  const preservadas = parcelas.length - elegiveis.length;

  if (elegiveis.length === 0) {
    return {
      success: false,
      error:
        "Nenhuma parcela deste lote/período pode ser excluída (todas já possuem pagamento ou comprovante em análise).",
    };
  }

  const idsElegiveis = elegiveis.map((p) => p.id);

  const { error: deleteError } = await supabase
    .from("parcelas")
    .delete()
    .in("id", idsElegiveis);

  if (deleteError) {
    return {
      success: false,
      error: `Erro ao excluir parcelas do lote: ${deleteError.message}`,
    };
  }

  const adminClient = createAdminClient();
  await adminClient.from("logs_auditoria").insert({
    ator_id: authCheck.adminId,
    acao: "EXCLUSAO_PARCELAS_LOTE",
    entidade_afetada: "parcelas",
    entidade_id: loteId,
    detalhes_json: {
      criterio: mesCorte ? "lote_a_partir_mes" : "lote_inteiro",
      lote_id: loteId,
      mes_corte: mesCorte,
      quantidade_excluida: idsElegiveis.length,
      quantidade_preservada: preservadas,
    },
  });

  revalidatePath("/admin/parcelas");
  revalidatePath("/admin");

  return {
    success: true,
    data: { excluidas: idsElegiveis.length, preservadas },
  };
}

