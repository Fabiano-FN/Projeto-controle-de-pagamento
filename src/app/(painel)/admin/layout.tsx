import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserAndProfile } from "@/lib/supabase/queries";
import { Badge } from "@/components/ui/badge";
import { LogoutButton } from "@/features/auth/components/logout-button";
import { AdminNav } from "./admin-nav";

export default async function AdminLayout({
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

  if (perfil.role !== "admin") {
    redirect("/aluno");
  }

  const supabase = await createClient();
  const { count: pendingAprovacoesCount } = await supabase
    .from("pagamentos")
    .select("id", { count: "exact", head: true })
    .eq("status_validacao", "aguardando");

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900">
                Painel da Tesouraria — Atlética Medicina
              </h1>
              <p className="text-xs text-slate-500">
                {perfil.nome_completo} ({perfil.email})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Badge variant="success">Tesoureiro (Admin)</Badge>
            <LogoutButton />
          </div>
        </div>

        <AdminNav pendingAprovacoesCount={pendingAprovacoesCount ?? 0} />
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  );
}
