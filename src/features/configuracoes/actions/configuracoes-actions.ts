"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  validateAndNormalizePixConfig,
  type PixConfigInput,
  type PixConfigNormalized,
} from "@/features/configuracoes/validations/pix";

export interface ConfigActionResult<T = undefined> {
  success: boolean;
  error?: string;
  data?: T;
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
      error: "Acesso negado: apenas o Tesoureiro pode alterar a Chave PIX.",
    };
  }

  return { ok: true, adminId: user.id };
}

/**
 * Atualiza a configuração única (id = 1) da Chave PIX da Atlética em
 * `public.configuracoes_atletica` e grava a alteração em `public.logs_auditoria`.
 */
export async function salvarConfiguracaoPixAction(
  input: PixConfigInput
): Promise<ConfigActionResult<PixConfigNormalized>> {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) {
    return { success: false, error: authCheck.error };
  }

  const validation = validateAndNormalizePixConfig(input);
  if (!validation.ok) {
    return { success: false, error: validation.error };
  }

  const normalized = validation.data;
  const supabase = await createClient();

  const { data: antes } = await supabase
    .from("configuracoes_atletica")
    .select("tipo_chave, chave_pix, nome_beneficiario, cidade_beneficiario")
    .eq("id", 1)
    .single();

  const { error: updateError } = await supabase
    .from("configuracoes_atletica")
    .update({
      tipo_chave: normalized.tipoChave,
      chave_pix: normalized.chavePix,
      nome_beneficiario: normalized.nomeBeneficiario,
      cidade_beneficiario: normalized.cidadeBeneficiario,
      updated_at: new Date().toISOString(),
      atualizado_por: authCheck.adminId,
    })
    .eq("id", 1);

  if (updateError) {
    return {
      success: false,
      error: `Erro ao salvar configuração PIX: ${updateError.message}`,
    };
  }

  const adminClient = createAdminClient();
  await adminClient.from("logs_auditoria").insert({
    ator_id: authCheck.adminId,
    acao: "ATUALIZACAO_CONFIG_PIX",
    entidade_afetada: "configuracoes_atletica",
    entidade_id: null,
    detalhes_json: {
      antes,
      depois: {
        tipo_chave: normalized.tipoChave,
        chave_pix: normalized.chavePix,
        nome_beneficiario: normalized.nomeBeneficiario,
        cidade_beneficiario: normalized.cidadeBeneficiario,
      },
    },
  });

  revalidatePath("/admin/configuracoes");
  revalidatePath("/admin");

  return {
    success: true,
    data: normalized,
  };
}
