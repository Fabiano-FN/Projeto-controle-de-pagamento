import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export interface CurrentUserProfile {
  id: string;
  nome_completo: string;
  email: string;
  cpf: string | null;
  matricula_ou_turma: string | null;
  role: "admin" | "aluno";
  precisa_trocar_senha: boolean;
  saldo_credito: number;
  ativo: boolean;
}

/**
 * Busca o usuário autenticado e seu perfil no banco UMA ÚNICA VEZ por requisição HTTP
 * usando `React.cache()`. Assim, se Layout e Page chamarem esta função na mesma
 * renderização, o Supabase só é consultado 1 vez.
 */
export const getCurrentUserAndProfile = cache(
  async (): Promise<{
    userId: string | null;
    perfil: CurrentUserProfile | null;
  }> => {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { userId: null, perfil: null };
    }

    const { data: perfil } = await supabase
      .from("perfis")
      .select(
        "id, nome_completo, email, cpf, matricula_ou_turma, role, precisa_trocar_senha, saldo_credito, ativo"
      )
      .eq("id", user.id)
      .single();

    return {
      userId: user.id,
      perfil: (perfil as CurrentUserProfile | null) ?? null,
    };
  }
);
