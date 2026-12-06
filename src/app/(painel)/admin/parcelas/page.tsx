import { createClient } from "@/lib/supabase/server";
import {
  ParcelasManager,
  type AlunoAtivoOption,
  type ParcelaRow,
} from "@/features/parcelas/components/parcelas-manager";
import { type RegraRecorrenciaRow } from "@/features/parcelas/components/regras-recorrencia-panel";

interface RawParcelaView {
  id: string;
  aluno_id: string;
  descricao: string;
  mes_referencia: string;
  valor_original: number | string;
  valor_pago_acumulado: number | string;
  valor_pendente: number | string;
  data_vencimento: string;
  status: "pendente" | "pago";
  situacao: "pendente" | "atrasado" | "pago";
  qtd_alocacoes: number;
  tem_pagamento_em_analise: boolean;
  lote_id: string | null;
}

export default async function AdminParcelasPage() {
  const supabase = await createClient();

  const [alunosRes, parcelasRes, regrasRes] = await Promise.all([
    supabase
      .from("perfis")
      .select("id, nome_completo, email, matricula_ou_turma, saldo_credito, ativo")
      .eq("role", "aluno")
      .order("nome_completo", { ascending: true }),
    supabase
      .from("vw_parcelas_situacao")
      .select(
        "id, aluno_id, descricao, mes_referencia, valor_original, valor_pago_acumulado, valor_pendente, data_vencimento, status, situacao, qtd_alocacoes, tem_pagamento_em_analise, lote_id"
      )
      .order("data_vencimento", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("regras_recorrencia")
      .select(
        "id, descricao_base, valor_original, dia_vencimento, turma_filtro, mes_inicio, mes_fim, ativa, ultima_execucao_mes, created_at"
      )
      .order("created_at", { ascending: false }),
  ]);

  const todosAlunos = alunosRes.data ?? [];
  const alunosMap = new Map(todosAlunos.map((a) => [a.id, a]));

  const alunosAtivos: AlunoAtivoOption[] = todosAlunos
    .filter((a) => a.ativo)
    .map((a) => ({
      id: a.id,
      nome_completo: a.nome_completo,
      email: a.email,
      matricula_ou_turma: a.matricula_ou_turma,
      saldo_credito: Number(a.saldo_credito ?? 0),
    }));

  const initialParcelas: ParcelaRow[] = (
    (parcelasRes.data ?? []) as RawParcelaView[]
  ).map((p) => {
    const aluno = alunosMap.get(p.aluno_id);
    return {
      id: p.id,
      aluno_id: p.aluno_id,
      aluno_nome: aluno?.nome_completo ?? "Aluno",
      aluno_email: aluno?.email ?? "",
      aluno_turma: aluno?.matricula_ou_turma ?? null,
      descricao: p.descricao,
      mes_referencia: p.mes_referencia,
      valor_original: Number(p.valor_original ?? 0),
      valor_pago_acumulado: Number(p.valor_pago_acumulado ?? 0),
      valor_pendente: Number(p.valor_pendente ?? 0),
      data_vencimento: p.data_vencimento,
      status: p.status,
      situacao: p.situacao,
      qtd_alocacoes: Number(p.qtd_alocacoes ?? 0),
      tem_pagamento_em_analise: Boolean(p.tem_pagamento_em_analise),
      lote_id: p.lote_id,
    };
  });

  const migrationMissing = Boolean(regrasRes.error);
  const regrasRecorrencia: RegraRecorrenciaRow[] = (regrasRes.data ?? []).map(
    (r) => ({
      ...r,
      valor_original: Number(r.valor_original ?? 0),
    })
  );

  return (
    <ParcelasManager
      alunosAtivos={alunosAtivos}
      initialParcelas={initialParcelas}
      regrasRecorrencia={regrasRecorrencia}
      migrationMissing={migrationMissing}
    />
  );
}
