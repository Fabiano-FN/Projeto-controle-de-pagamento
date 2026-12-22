import { createClient } from "@/lib/supabase/server";
import { FilaAprovacaoWorkspace } from "@/features/aprovacoes/components/fila-aprovacao-workspace";
import {
  type DuplicadoHashOcorrencia,
  type FilaAprovacaoItem,
  type FilaAprovacaoParcela,
  type StatusValidacao,
} from "@/features/aprovacoes/types";

interface RawAlunoRow {
  id: string;
  nome_completo: string;
  email: string;
  matricula_ou_turma: string | null;
  saldo_credito: number | string;
}

interface RawPagamentoFilaRow {
  id: string;
  aluno_id: string;
  parcela_alvo_inicial_id: string | null;
  valor_informado: number | string;
  data_pagamento: string;
  comprovante_path: string | null;
  comprovante_mime_type: string | null;
  comprovante_tamanho_bytes: number | string | null;
  comprovante_hash: string | null;
  arquivo_excluido: boolean;
  created_at: string;
  aluno: RawAlunoRow | RawAlunoRow[] | null;
}

interface RawParcelaSituacaoRow {
  id: string;
  aluno_id?: string;
  descricao: string;
  mes_referencia: string;
  valor_original: number | string;
  valor_pago_acumulado: number | string;
  valor_pendente: number | string;
  data_vencimento: string;
  situacao: "pendente" | "atrasado" | "pago";
  qtd_alocacoes: number | string;
  created_at: string;
}

interface RawHashMatchRow {
  id: string;
  aluno_id: string;
  valor_informado: number | string;
  data_pagamento: string;
  status_validacao: StatusValidacao;
  created_at: string;
  comprovante_hash: string;
  aluno:
    | { nome_completo: string }
    | { nome_completo: string }[]
    | null;
}

function unwrapOne<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export default async function AdminAprovacoesPage() {
  const supabase = await createClient();

  const { data: pagamentosData, error: pagamentosError } = await supabase
    .from("pagamentos")
    .select(
      `
        id,
        aluno_id,
        parcela_alvo_inicial_id,
        valor_informado,
        data_pagamento,
        comprovante_path,
        comprovante_mime_type,
        comprovante_tamanho_bytes,
        comprovante_hash,
        arquivo_excluido,
        created_at,
        aluno:perfis!aluno_id (
          id,
          nome_completo,
          email,
          matricula_ou_turma,
          saldo_credito
        )
      `
    )
    .eq("status_validacao", "aguardando")
    .order("created_at", { ascending: true });

  if (pagamentosError) {
    throw new Error(
      `Erro ao carregar fila de aprovação: ${pagamentosError.message}`
    );
  }

  const rows = (pagamentosData ?? []) as unknown as RawPagamentoFilaRow[];

  const parcelaIds = Array.from(
    new Set(
      rows
        .map((r) => r.parcela_alvo_inicial_id)
        .filter((id): id is string => Boolean(id))
    )
  );

  const alunoIds = Array.from(
    new Set(rows.map((r) => r.aluno_id).filter(Boolean))
  );

  const hashes = Array.from(
    new Set(
      rows
        .map((r) => r.comprovante_hash)
        .filter((h): h is string => Boolean(h))
    )
  );

  const [parcelasRes, parcelasAlunosRes, hashesRes] = await Promise.all([
    parcelaIds.length > 0
      ? supabase
          .from("vw_parcelas_situacao")
          .select(
            "id, descricao, mes_referencia, valor_original, valor_pago_acumulado, valor_pendente, data_vencimento, situacao, qtd_alocacoes, created_at"
          )
          .in("id", parcelaIds)
      : Promise.resolve({ data: [], error: null }),
    alunoIds.length > 0
      ? supabase
          .from("vw_parcelas_situacao")
          .select(
            "id, aluno_id, descricao, mes_referencia, valor_original, valor_pago_acumulado, valor_pendente, data_vencimento, situacao, qtd_alocacoes, created_at"
          )
          .in("aluno_id", alunoIds)
          .eq("status", "pendente")
          .order("data_vencimento", { ascending: true })
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: [], error: null }),
    hashes.length > 0
      ? supabase
          .from("pagamentos")
          .select(
            `
              id,
              aluno_id,
              valor_informado,
              data_pagamento,
              status_validacao,
              created_at,
              comprovante_hash,
              aluno:perfis!aluno_id (
                nome_completo
              )
            `
          )
          .in("comprovante_hash", hashes)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (parcelasRes.error) {
    throw new Error(
      `Erro ao carregar parcelas da fila: ${parcelasRes.error.message}`
    );
  }

  if (parcelasAlunosRes.error) {
    throw new Error(
      `Erro ao carregar parcelas pendentes dos alunos: ${parcelasAlunosRes.error.message}`
    );
  }

  if (hashesRes.error) {
    throw new Error(
      `Erro ao verificar hashes duplicados: ${hashesRes.error.message}`
    );
  }

  const parcelasMap = new Map<string, FilaAprovacaoParcela>();
  for (const p of (parcelasRes.data ?? []) as unknown as RawParcelaSituacaoRow[]) {
    parcelasMap.set(p.id, {
      id: p.id,
      descricao: p.descricao,
      mes_referencia: p.mes_referencia,
      valor_original: Number(p.valor_original ?? 0),
      valor_pago_acumulado: Number(p.valor_pago_acumulado ?? 0),
      valor_pendente: Number(p.valor_pendente ?? 0),
      data_vencimento: p.data_vencimento,
      situacao: p.situacao,
      qtd_alocacoes: Number(p.qtd_alocacoes ?? 0),
      created_at: p.created_at,
    });
  }

  const parcelasPorAlunoMap = new Map<string, FilaAprovacaoParcela[]>();
  for (const p of (parcelasAlunosRes.data ??
    []) as unknown as RawParcelaSituacaoRow[]) {
    if (!p.aluno_id) continue;
    const list = parcelasPorAlunoMap.get(p.aluno_id) ?? [];
    list.push({
      id: p.id,
      descricao: p.descricao,
      mes_referencia: p.mes_referencia,
      valor_original: Number(p.valor_original ?? 0),
      valor_pago_acumulado: Number(p.valor_pago_acumulado ?? 0),
      valor_pendente: Number(p.valor_pendente ?? 0),
      data_vencimento: p.data_vencimento,
      situacao: p.situacao,
      qtd_alocacoes: Number(p.qtd_alocacoes ?? 0),
      created_at: p.created_at,
    });
    parcelasPorAlunoMap.set(p.aluno_id, list);
  }

  const hashesMap = new Map<string, RawHashMatchRow[]>();
  for (const m of (hashesRes.data ?? []) as unknown as RawHashMatchRow[]) {
    const list = hashesMap.get(m.comprovante_hash) ?? [];
    list.push(m);
    hashesMap.set(m.comprovante_hash, list);
  }

  const itens: FilaAprovacaoItem[] = rows.map((row) => {
    const alunoRaw = unwrapOne(row.aluno);
    const matches = row.comprovante_hash
      ? hashesMap.get(row.comprovante_hash) ?? []
      : [];

    const duplicados: DuplicadoHashOcorrencia[] = matches
      .filter((m) => m.id !== row.id)
      .map((m) => {
        const matchAluno = unwrapOne(m.aluno);
        return {
          id: m.id,
          aluno_id: m.aluno_id,
          aluno_nome: matchAluno?.nome_completo ?? "Aluno não identificado",
          valor_informado: Number(m.valor_informado ?? 0),
          data_pagamento: m.data_pagamento,
          status_validacao: m.status_validacao,
          created_at: m.created_at,
        };
      });

    return {
      id: row.id,
      valor_informado: Number(row.valor_informado ?? 0),
      data_pagamento: row.data_pagamento,
      created_at: row.created_at,
      comprovante_path: row.comprovante_path,
      comprovante_mime_type: row.comprovante_mime_type,
      comprovante_tamanho_bytes: Number(row.comprovante_tamanho_bytes ?? 0),
      comprovante_hash: row.comprovante_hash,
      arquivo_excluido: Boolean(row.arquivo_excluido),
      aluno: {
        id: alunoRaw?.id ?? row.aluno_id,
        nome_completo: alunoRaw?.nome_completo ?? "Aluno não identificado",
        email: alunoRaw?.email ?? "",
        matricula_ou_turma: alunoRaw?.matricula_ou_turma ?? null,
        saldo_credito: Number(alunoRaw?.saldo_credito ?? 0),
      },
      parcela_alvo: row.parcela_alvo_inicial_id
        ? parcelasMap.get(row.parcela_alvo_inicial_id) ?? null
        : null,
      parcelas_pendentes_aluno: parcelasPorAlunoMap.get(row.aluno_id) ?? [],
      duplicados,
    };
  });

  return <FilaAprovacaoWorkspace itens={itens} />;
}
