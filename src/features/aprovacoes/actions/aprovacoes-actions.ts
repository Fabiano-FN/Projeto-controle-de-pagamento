"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type {
  AprovacaoAlocacaoResumo,
  AprovacaoResultado,
} from "@/features/aprovacoes/types";

export interface AprovacaoActionResult<T = undefined> {
  success: boolean;
  error?: string;
  data?: T;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Garante que quem chama a ação é um Tesoureiro (admin) ativo e retorna
 * o cliente autenticado para preservar `auth.uid()` nas RPCs do Postgres.
 */
async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false as const,
      error: "Sessão expirada. Faça login novamente.",
    };
  }

  const { data: perfil } = await supabase
    .from("perfis")
    .select("role, ativo")
    .eq("id", user.id)
    .single();

  if (!perfil || perfil.role !== "admin" || !perfil.ativo) {
    return {
      ok: false as const,
      error: "Acesso negado: apenas o Tesoureiro pode realizar esta operação.",
    };
  }

  return { ok: true as const, supabase, adminId: user.id };
}

function mapRpcError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("já foi avaliado")) {
    return "Este pagamento já foi avaliado em outra sessão ou aba. Atualize a fila.";
  }
  if (lower.includes("não encontrado")) {
    return "Pagamento não encontrado na fila de aprovação.";
  }
  if (lower.includes("apenas o tesoureiro")) {
    return "Apenas o Tesoureiro ativo pode aprovar pagamentos.";
  }
  return `Não foi possível aprovar o pagamento: ${message}`;
}

function normalizeAprovacaoResultado(raw: unknown): AprovacaoResultado {
  const obj = (raw ?? {}) as Record<string, unknown>;
  const rawAlocacoes = Array.isArray(obj.alocacoes) ? obj.alocacoes : [];

  const alocacoes: AprovacaoAlocacaoResumo[] = rawAlocacoes.map((item) => {
    const row = (item ?? {}) as Record<string, unknown>;
    return {
      parcela_id: String(row.parcela_id ?? ""),
      mes_referencia: String(row.mes_referencia ?? ""),
      valor_alocado: Number(row.valor_alocado ?? 0),
      quitou: Boolean(row.quitou),
      saldo_negativo_gerado:
        row.saldo_negativo_gerado !== undefined
          ? Number(row.saldo_negativo_gerado)
          : undefined,
    };
  });

  return {
    pagamento_id: String(obj.pagamento_id ?? ""),
    saldo_negativo_quitado: Number(obj.saldo_negativo_quitado ?? 0),
    alocacoes,
    saldo_gerado: Number(obj.saldo_gerado ?? 0),
    saldo_negativo_gerado: Number(obj.saldo_negativo_gerado ?? 0),
  };
}

export async function aprovarPagamentoAction(input: {
  pagamentoId: string;
  confirmadoHashCritico?: boolean;
}): Promise<AprovacaoActionResult<AprovacaoResultado>> {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) {
    return { success: false, error: authCheck.error };
  }

  const { supabase } = authCheck;
  const pagamentoId = (input.pagamentoId ?? "").trim();

  if (!UUID_REGEX.test(pagamentoId)) {
    return { success: false, error: "Identificador de pagamento inválido." };
  }

  const { data: pagamento, error: fetchError } = await supabase
    .from("pagamentos")
    .select("id, status_validacao, comprovante_hash")
    .eq("id", pagamentoId)
    .single();

  if (fetchError || !pagamento) {
    return {
      success: false,
      error: "Pagamento não encontrado na fila de aprovação.",
    };
  }

  if (pagamento.status_validacao !== "aguardando") {
    return {
      success: false,
      error: "Este pagamento já foi avaliado anteriormente. A fila será atualizada.",
    };
  }

  // Defesa em profundidade: se houver outro comprovante com o mesmo hash
  // já aprovado ou aguardando, exige confirmação explícita do tesoureiro.
  if (pagamento.comprovante_hash) {
    const { count, error: hashError } = await supabase
      .from("pagamentos")
      .select("id", { count: "exact", head: true })
      .eq("comprovante_hash", pagamento.comprovante_hash)
      .neq("id", pagamentoId)
      .in("status_validacao", ["aprovado", "aguardando"]);

    if (hashError) {
      return {
        success: false,
        error: "Erro ao validar duplicidade do comprovante.",
      };
    }

    if ((count ?? 0) > 0 && !input.confirmadoHashCritico) {
      return {
        success: false,
        error:
          "Este comprovante possui hash duplicado com outro envio aprovado ou em análise. Marque a caixa de ciência para confirmar.",
      };
    }
  }

  const { data: rpcData, error: rpcError } = await supabase.rpc(
    "aprovar_pagamento",
    {
      p_pagamento_id: pagamentoId,
    }
  );

  if (rpcError) {
    return {
      success: false,
      error: mapRpcError(rpcError.message),
    };
  }

  revalidatePath("/admin/aprovacoes");
  revalidatePath("/admin");
  revalidatePath("/admin/parcelas");
  revalidatePath("/admin/alunos");
  revalidatePath("/aluno");
  revalidatePath("/aluno/comprovantes");

  return {
    success: true,
    data: normalizeAprovacaoResultado(rpcData),
  };
}
