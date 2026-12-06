import { redirect } from "next/navigation";
import { getCurrentUserAndProfile } from "@/lib/supabase/queries";
import { PrimeiroAcessoForm } from "@/features/auth/components/primeiro-acesso-form";

export default async function PrimeiroAcessoPage() {
  const { userId, perfil } = await getCurrentUserAndProfile();

  if (!userId || !perfil) {
    redirect("/login");
  }

  if (!perfil.precisa_trocar_senha) {
    redirect(perfil.role === "admin" ? "/admin" : "/aluno");
  }

  return <PrimeiroAcessoForm />;
}
