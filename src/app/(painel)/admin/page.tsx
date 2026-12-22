import Link from "next/link";
import { Users, Receipt, QrCode, ArrowRight, CheckCircle2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default async function AdminHomePage() {
  const supabase = await createClient();

  const [alunosRes, parcelasPendentesRes, pixRes, aprovacoesPendentesRes] =
    await Promise.all([
      supabase
        .from("perfis")
        .select("id", { count: "exact", head: true })
        .eq("role", "aluno")
        .eq("ativo", true),
      supabase
        .from("parcelas")
        .select("id", { count: "exact", head: true })
        .eq("status", "pendente"),
      supabase
        .from("configuracoes_atletica")
        .select("chave_pix, nome_beneficiario")
        .eq("id", 1)
        .single(),
      supabase
        .from("pagamentos")
        .select("id", { count: "exact", head: true })
        .eq("status_validacao", "aguardando"),
    ]);

  const pixConfigurado = Boolean(
    pixRes.data?.chave_pix && pixRes.data?.nome_beneficiario
  );
  const qtdAprovacoes = aprovacoesPendentesRes.count ?? 0;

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
              <CardTitle className="text-lg">Fila de Aprovação</CardTitle>
              <CheckCircle2 className="h-5 w-5 text-emerald-700" />
            </div>
            <CardDescription>
              Conferência de comprovantes enviados pelos alunos com alerta de
              duplicidade e contexto financeiro.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between gap-2">
            <div>
              <p className="text-2xl font-bold text-slate-900">
                {qtdAprovacoes}
              </p>
              <p className="text-xs text-slate-500">
                {qtdAprovacoes === 1
                  ? "pagamento aguardando"
                  : "pagamentos aguardando"}
              </p>
            </div>
            <Button
              asChild
              size="sm"
              variant={qtdAprovacoes > 0 ? "default" : "outline"}
            >
              <Link href="/admin/aprovacoes">
                Revisar fila
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">Gestão de Alunos</CardTitle>
              <Users className="h-5 w-5 text-emerald-700" />
            </div>
            <CardDescription>
              Pré-cadastro individual, edição de turma/CPF e reset de senha
              provisória com cópia para WhatsApp.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between gap-2">
            <div>
              <p className="text-2xl font-bold text-slate-900">
                {alunosRes.count ?? 0}
              </p>
              <p className="text-xs text-slate-500">alunos ativos</p>
            </div>
            <Button asChild size="sm">
              <Link href="/admin/alunos">
                Gerenciar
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
              Lançamento individual ou em lote com filtro por turma e abatimento
              automático de saldo.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between gap-2">
            <div>
              <p className="text-2xl font-bold text-slate-900">
                {parcelasPendentesRes.count ?? 0}
              </p>
              <p className="text-xs text-slate-500">parcelas em aberto</p>
            </div>
            <Button asChild size="sm">
              <Link href="/admin/parcelas">
                Gerenciar
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">Chave PIX da Atlética</CardTitle>
              <QrCode className="h-5 w-5 text-emerald-700" />
            </div>
            <CardDescription>
              Configuração da chave recebedora usada no QR Code PIX Estático dos
              alunos.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between gap-2">
            <div>
              <Badge variant={pixConfigurado ? "success" : "warning"}>
                {pixConfigurado ? "Configurada" : "Pendente"}
              </Badge>
              <p className="mt-1 truncate max-w-[140px] text-xs text-slate-500">
                {pixRes.data?.chave_pix ?? "Nenhuma chave"}
              </p>
            </div>
            <Button asChild size="sm" variant={pixConfigurado ? "outline" : "default"}>
              <Link href="/admin/configuracoes">
                Configurar
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
