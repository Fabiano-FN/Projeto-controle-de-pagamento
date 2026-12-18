import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserAndProfile } from "@/lib/supabase/queries";
import {
  AlunoDashboard,
  type AlunoParcelaItem,
  type PagamentoAguardandoInfo,
} from "@/features/portal-aluno/components/aluno-dashboard";
import { type PixAtleticaConfig } from "@/features/portal-aluno/components/pagar-parcela-dialog";

interface RawAlunoParcelaView {
  id: string;
  descricao: string;
  mes_referencia: string;
  valor_original: number | string;
  valor_pago_acumulado: number | string;
  valor_pendente: number | string;
  valor_transferido_saldo_negativo: number | string;
  data_vencimento: string;
  status: "pendente" | "pago";
  situacao: "pendente" | "atrasado" | "pago";
  qtd_alocacoes: number;
  tem_pagamento_em_analise: boolean;
}

export default async function AlunoHomePage() {
  const { userId, perfil } = await getCurrentUserAndProfile();

  if (!userId || !perfil) {
    redirect("/login");
  }

  const supabase = await createClient();

  // RLS + security_invoker garantem no banco que o aluno só enxerga os próprios registros.
  const [parcelasRes, aguardandoRes, pixRes] = await Promise.all([
    supabase
      .from("vw_parcelas_situacao")
      .select(
        "id, descricao, mes_referencia, valor_original, valor_pago_acumulado, valor_pendente, valor_transferido_saldo_negativo, data_vencimento, status, situacao, qtd_alocacoes, tem_pagamento_em_analise"
      )
      .eq("aluno_id", userId)
      .order("data_vencimento", { ascending: true }),
    supabase
      .from("pagamentos")
      .select(
        "id, valor_informado, data_pagamento, parcela_alvo_inicial_id, created_at"
      )
      .eq("aluno_id", userId)
      .eq("status_validacao", "aguardando")
      .maybeSingle(),
    supabase
      .from("configuracoes_atletica")
      .select("chave_pix, nome_beneficiario, cidade_beneficiario")
      .eq("id", 1)
      .single(),
  ]);

  const parcelas: AlunoParcelaItem[] = (
    (parcelasRes.data ?? []) as RawAlunoParcelaView[]
  ).map((p) => ({
    id: p.id,
    descricao: p.descricao,
    mes_referencia: p.mes_referencia,
    valor_original: Number(p.valor_original ?? 0),
    valor_pago_acumulado: Number(p.valor_pago_acumulado ?? 0),
    valor_pendente: Number(p.valor_pendente ?? 0),
    valor_transferido_saldo_negativo: Number(
      p.valor_transferido_saldo_negativo ?? 0
    ),
    data_vencimento: p.data_vencimento,
    status: p.status,
    situacao: p.situacao,
    qtd_alocacoes: Number(p.qtd_alocacoes ?? 0),
    tem_pagamento_em_analise: Boolean(p.tem_pagamento_em_analise),
  }));

  const pagamentoEmAnalise: PagamentoAguardandoInfo | null = aguardandoRes.data
    ? {
        id: aguardandoRes.data.id,
        valor_informado: Number(aguardandoRes.data.valor_informado ?? 0),
        data_pagamento: aguardandoRes.data.data_pagamento,
        parcela_alvo_inicial_id: aguardandoRes.data.parcela_alvo_inicial_id,
        created_at: aguardandoRes.data.created_at,
      }
    : null;

  const pixConfig: PixAtleticaConfig = {
    chave_pix: pixRes.data?.chave_pix ?? null,
    nome_beneficiario: pixRes.data?.nome_beneficiario ?? null,
    cidade_beneficiario: pixRes.data?.cidade_beneficiario ?? null,
  };

  return (
    <AlunoDashboard
      alunoId={userId}
      nomeCompleto={perfil.nome_completo}
      saldoCredito={Number(perfil.saldo_credito ?? 0)}
      parcelas={parcelas}
      pagamentoEmAnalise={pagamentoEmAnalise}
      pixConfig={pixConfig}
    />
  );
}
