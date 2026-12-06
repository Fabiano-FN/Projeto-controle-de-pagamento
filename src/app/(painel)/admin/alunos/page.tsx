import { createClient } from "@/lib/supabase/server";
import {
  AlunosManager,
  type AlunoRow,
} from "@/features/alunos/components/alunos-manager";

export default async function AdminAlunosPage() {
  const supabase = await createClient();

  const { data: alunos } = await supabase
    .from("perfis")
    .select(
      "id, nome_completo, cpf, email, matricula_ou_turma, precisa_trocar_senha, saldo_credito, ativo, created_at"
    )
    .eq("role", "aluno")
    .order("nome_completo", { ascending: true });

  return <AlunosManager initialAlunos={(alunos ?? []) as AlunoRow[]} />;
}
