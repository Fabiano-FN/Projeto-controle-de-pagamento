import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserAndProfile } from "@/lib/supabase/queries";
import {
  MeusComprovantesList,
  type ComprovanteAlocacaoItem,
  type ComprovanteParcelaRef,
  type MeuComprovanteItem,
} from "@/features/portal-aluno/components/meus-comprovantes-list";

interface RawParcelaRef {
  id: string;
  descricao: string;
  mes_referencia: string;
}

interface RawAlocacaoRow {
  id: string;
  valor_alocado: number | string;
  parcela: RawParcelaRef | RawParcelaRef[] | null;
}

interface RawPagamentoRow {
  id: string;
  valor_informado: number | string;
  data_pagamento: string;
  comprovante_path: string;
  comprovante_mime_type: string;
  comprovante_tamanho_bytes: number | string;
  arquivo_excluido: boolean;
  status_validacao: "aguardando" | "aprovado" | "recusado";
  motivo_recusa: string | null;
  data_avaliacao: string | null;
  created_at: string;
  parcela_alvo: RawParcelaRef | RawParcelaRef[] | null;
  alocacoes: RawAlocacaoRow[] | null;
}

function unwrapOne<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function mapParcelaRef(
  raw: RawParcelaRef | RawParcelaRef[] | null | undefined
): ComprovanteParcelaRef | null {
  const item = unwrapOne(raw);
  if (!item) return null;
  return {
    id: item.id,
    descricao: item.descricao,
    mes_referencia: item.mes_referencia,
  };
}

export default async function MeusComprovantesPage() {
  const { userId, perfil } = await getCurrentUserAndProfile();

  if (!userId || !perfil) {
    redirect("/login");
  }

  const supabase = await createClient();

  // RLS garante no banco que o aluno só lê os próprios pagamentos e alocações.
  const { data, error } = await supabase
    .from("pagamentos")
    .select(
      `
        id,
        valor_informado,
        data_pagamento,
        comprovante_path,
        comprovante_mime_type,
        comprovante_tamanho_bytes,
        arquivo_excluido,
        status_validacao,
        motivo_recusa,
        data_avaliacao,
        created_at,
        parcela_alvo:parcelas!parcela_alvo_inicial_id (
          id,
          descricao,
          mes_referencia
        ),
        alocacoes:alocacoes_pagamento (
          id,
          valor_alocado,
          parcela:parcelas (
            id,
            descricao,
            mes_referencia
          )
        )
      `
    )
    .eq("aluno_id", userId)
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(`Erro ao carregar comprovantes: ${error.message}`);
  }

  const comprovantes: MeuComprovanteItem[] = (
    (data ?? []) as unknown as RawPagamentoRow[]
  ).map((row) => {
    const alocacoes: ComprovanteAlocacaoItem[] = (row.alocacoes ?? []).map(
      (aloc) => ({
        id: aloc.id,
        valor_alocado: Number(aloc.valor_alocado ?? 0),
        parcela: mapParcelaRef(aloc.parcela),
      })
    );

    return {
      id: row.id,
      valor_informado: Number(row.valor_informado ?? 0),
      data_pagamento: row.data_pagamento,
      comprovante_path: row.comprovante_path,
      comprovante_mime_type: row.comprovante_mime_type,
      comprovante_tamanho_bytes: Number(row.comprovante_tamanho_bytes ?? 0),
      arquivo_excluido: Boolean(row.arquivo_excluido),
      status_validacao: row.status_validacao,
      motivo_recusa: row.motivo_recusa,
      data_avaliacao: row.data_avaliacao,
      created_at: row.created_at,
      parcela_alvo: mapParcelaRef(row.parcela_alvo),
      alocacoes,
    };
  });

  return <MeusComprovantesList comprovantes={comprovantes} />;
}
