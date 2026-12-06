import Link from "next/link";
import { Users, Receipt, ArrowRight } from "lucide-react";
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

  const [alunosRes, parcelasPendentesRes] = await Promise.all([
    supabase
      .from("perfis")
      .select("id", { count: "exact", head: true })
      .eq("role", "aluno")
      .eq("ativo", true),
    supabase
      .from("parcelas")
      .select("id", { count: "exact", head: true })
      .eq("status", "pendente"),
  ]);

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
                {alunosRes.count ?? 0}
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

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">Lançamento de Parcelas</CardTitle>
              <Receipt className="h-5 w-5 text-emerald-700" />
            </div>
            <CardDescription>
              Lançamento individual ou em lote com filtro por turma, abatimento
              automático de saldo e controle de vencimentos.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <div>
              <p className="text-2xl font-bold text-slate-900">
                {parcelasPendentesRes.count ?? 0}
              </p>
              <p className="text-xs text-slate-500">parcelas em aberto</p>
            </div>
            <Button asChild>
              <Link href="/admin/parcelas">
                Gerenciar Parcelas
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
