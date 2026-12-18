import { redirect } from "next/navigation";
import { UserCheck } from "lucide-react";
import { getCurrentUserAndProfile } from "@/lib/supabase/queries";
import { Badge } from "@/components/ui/badge";
import { LogoutButton } from "@/features/auth/components/logout-button";
import { AlunoNav } from "./aluno-nav";

export default async function AlunoLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { userId, perfil } = await getCurrentUserAndProfile();

  if (!userId || !perfil) {
    redirect("/login");
  }

  if (!perfil.ativo) {
    redirect("/login?erro=conta_desativada");
  }

  if (perfil.precisa_trocar_senha) {
    redirect("/primeiro-acesso");
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
              <UserCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold text-slate-900 sm:text-base">
                Atlética Medicina — Portal do Aluno
              </h1>
              <p className="truncate text-xs text-slate-500">
                {perfil.nome_completo}
                {perfil.matricula_ou_turma
                  ? ` • ${perfil.matricula_ou_turma}`
                  : ""}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <Badge variant="secondary" className="hidden sm:inline-flex">
              Membro
            </Badge>
            <LogoutButton />
          </div>
        </div>

        <AlunoNav />
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6 sm:py-8">{children}</main>
    </div>
  );
}
