import Link from "next/link";
import { Users, ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default async function AdminHomePage() {
  const supabase = await createClient();

  const { count: totalAlunosAtivos } = await supabase
    .from("perfis")
    .select("id", { count: "exact", head: true })
    .eq("role", "aluno")
    .eq("ativo", true);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">
          Visão Geral da Tesouraria
        </h2>
        <p className="text-sm text-slate-500">
          Acompanhe os cadastros e acesse rapidamente os módulos administrativos.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">Gestão de Alunos</CardTitle>
              <Users className="h-5 w-5 text-emerald-700" />
            </div>
            <CardDescription>
              Pré-cadastro individual, edição de turma/CPF e reset de senha
              provisória com cópia rápida para WhatsApp.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <div>
              <p className="text-2xl font-bold text-slate-900">
                {totalAlunosAtivos ?? 0}
              </p>
              <p className="text-xs text-slate-500">alunos ativos cadastrados</p>
            </div>
            <Button asChild>
              <Link href="/admin/alunos">
                Gerenciar Alunos
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
