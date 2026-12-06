import { createClient } from "@/lib/supabase/server";
import {
  ConfiguracaoPixForm,
  type ConfiguracaoPixInitial,
} from "@/features/configuracoes/components/configuracao-pix-form";

export default async function AdminConfiguracoesPage() {
  const supabase = await createClient();

  const { data: config } = await supabase
    .from("configuracoes_atletica")
    .select(
      "tipo_chave, chave_pix, nome_beneficiario, cidade_beneficiario, updated_at"
    )
    .eq("id", 1)
    .single();

  const initialConfig: ConfiguracaoPixInitial = {
    tipo_chave: (config?.tipo_chave as ConfiguracaoPixInitial["tipo_chave"]) ?? null,
    chave_pix: config?.chave_pix ?? null,
    nome_beneficiario: config?.nome_beneficiario ?? null,
    cidade_beneficiario: config?.cidade_beneficiario ?? null,
    updated_at: config?.updated_at ?? null,
  };

  return <ConfiguracaoPixForm initialConfig={initialConfig} />;
}
