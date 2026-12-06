"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export interface RecorrenciaActionResult<T = undefined> {
  success: boolean;
  error?: string;
  data?: T;
}

export interface ExecucaoRecorrenciaResumo {
  mes_referencia: string;
  regras_processadas: number;
  parcelas_criadas: number;
  ignoradas_duplicadas: number;
}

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
      error: "Acesso negado: apenas o Tesoureiro pode gerenciar recorrências.",
    };
  }

  return { ok: true, adminId: user.id };
}

/**
 * Cria uma regra de cobrança automática mensal em `public.regras_recorrencia`.
 */
export async function criarRegraRecorrenciaAction(input: {
  descricaoBase: string;
  valorOriginal: number;
  diaVencimento: number;
  turmaFiltro: string | null;
  mesInicio: string;
  mesFim: string | null;
}): Promise<RecorrenciaActionResult> {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) {
    return { success: false, error: authCheck.error };
  }

  const descricaoBase = input.descricaoBase.trim();
  const valorOriginal = Math.round(Number(input.valorOriginal) * 100) / 100;
  const diaVencimento = Math.floor(Number(input.diaVencimento));
  const turmaFiltro = input.turmaFiltro?.trim() || null;
  const mesInicio = input.mesInicio.trim();
  const mesFim = input.mesFim?.trim() || null;

  if (descricaoBase.length < 3 || descricaoBase.length > 80) {
    return {
      success: false,
      error: "Informe uma descrição base entre 3 e 80 caracteres (ex.: Mensalidade).",
    };
  }

  if (!Number.isFinite(valorOriginal) || valorOriginal <= 0) {
    return {
      success: false,
      error: "O valor da cobrança automática deve ser maior que zero.",
    };
  }

  if (diaVencimento < 1 || diaVencimento > 28) {
    return {
      success: false,
      error: "O dia de vencimento recorrente deve estar entre 1 e 28.",
    };
  }

  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mesInicio)) {
    return {
      success: false,
      error: "Informe um mês de início válido (AAAA-MM).",
    };
  }

  if (mesFim && !/^\d{4}-(0[1-9]|1[0-2])$/.test(mesFim)) {
    return {
      success: false,
      error: "Informe um mês final válido (AAAA-MM) ou deixe em branco para contínuo.",
    };
  }

  if (mesFim && mesFim < mesInicio) {
    return {
      success: false,
      error: "O mês final não pode ser anterior ao mês de início.",
    };
  }

  const supabase = await createClient();

  const { data: regra, error: insertError } = await supabase
    .from("regras_recorrencia")
    .insert({
      descricao_base: descricaoBase,
      valor_original: valorOriginal,
      dia_vencimento: diaVencimento,
      turma_filtro: turmaFiltro,
      mes_inicio: mesInicio,
      mes_fim: mesFim,
      criado_por: authCheck.adminId,
    })
    .select("id")
    .single();

  if (insertError || !regra) {
    return {
      success: false,
      error: `Erro ao criar regra automática: ${
        insertError?.message ?? "verifique se a migração SQL 001 foi executada."
      }`,
    };
  }

  const adminClient = createAdminClient();
  await adminClient.from("logs_auditoria").insert({
    ator_id: authCheck.adminId,
    acao: "CRIACAO_REGRA_RECORRENCIA",
    entidade_afetada: "regras_recorrencia",
    entidade_id: regra.id,
    detalhes_json: {
      descricao_base: descricaoBase,
      valor_original: valorOriginal,
      dia_vencimento: diaVencimento,
      turma_filtro: turmaFiltro,
      mes_inicio: mesInicio,
      mes_fim: mesFim,
    },
  });

  revalidatePath("/admin/parcelas");
  return { success: true };
}

/**
 * Pausa ou reativa uma regra de cobrança automática.
 */
export async function alternarStatusRegraAction(input: {
  regraId: string;
  novaAtiva: boolean;
}): Promise<RecorrenciaActionResult> {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) {
    return { success: false, error: authCheck.error };
  }

  const supabase = await createClient();

  const { error: updateError } = await supabase
    .from("regras_recorrencia")
    .update({ ativa: input.novaAtiva })
    .eq("id", input.regraId);

  if (updateError) {
    return {
      success: false,
      error: `Erro ao alterar status da regra: ${updateError.message}`,
    };
  }

  const adminClient = createAdminClient();
  await adminClient.from("logs_auditoria").insert({
    ator_id: authCheck.adminId,
    acao: input.novaAtiva
      ? "REATIVACAO_REGRA_RECORRENCIA"
      : "PAUSA_REGRA_RECORRENCIA",
    entidade_afetada: "regras_recorrencia",
    entidade_id: input.regraId,
    detalhes_json: { ativa: input.novaAtiva },
  });

  revalidatePath("/admin/parcelas");
  return { success: true };
}

/**
 * Exclui uma regra de cobrança automática (parcelas já geradas permanecem intactas).
 */
export async function excluirRegraRecorrenciaAction(
  regraId: string
): Promise<RecorrenciaActionResult> {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) {
    return { success: false, error: authCheck.error };
  }

  const supabase = await createClient();

  const { data: antes } = await supabase
    .from("regras_recorrencia")
    .select("descricao_base, valor_original, turma_filtro, mes_inicio, mes_fim")
    .eq("id", regraId)
    .single();

  const { error: deleteError } = await supabase
    .from("regras_recorrencia")
    .delete()
    .eq("id", regraId);

  if (deleteError) {
    return {
      success: false,
      error: `Erro ao excluir regra automática: ${deleteError.message}`,
    };
  }

  const adminClient = createAdminClient();
  await adminClient.from("logs_auditoria").insert({
    ator_id: authCheck.adminId,
    acao: "EXCLUSAO_REGRA_RECORRENCIA",
    entidade_afetada: "regras_recorrencia",
    entidade_id: regraId,
    detalhes_json: { regra_excluida: antes },
  });

  revalidatePath("/admin/parcelas");
  return { success: true };
}

/**
 * Executa sob demanda a função SQL `processar_regras_recorrencia` para um mês específico
 * (ou mês atual por padrão), permitindo ao Tesoureiro rodar/testar imediatamente.
 */
export async function executarRecorrenciaAgoraAction(
  mesReferencia?: string
): Promise<RecorrenciaActionResult<ExecucaoRecorrenciaResumo>> {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) {
    return { success: false, error: authCheck.error };
  }

  const supabase = await createClient();

  const { data, error } = await supabase.rpc("processar_regras_recorrencia", {
    p_mes_referencia: mesReferencia?.trim() || null,
  });

  if (error || !data) {
    return {
      success: false,
      error: `Não foi possível executar as regras automáticas: ${
        error?.message ?? "verifique se a migração SQL 001 foi aplicada no Supabase."
      }`,
    };
  }

  revalidatePath("/admin/parcelas");
  revalidatePath("/admin/alunos");
  revalidatePath("/admin");

  return {
    success: true,
    data: data as ExecucaoRecorrenciaResumo,
  };
}
