"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  KeyRound,
  MessageCircle,
  ShieldAlert,
} from "lucide-react";
import { type CredenciaisGeradas } from "@/features/alunos/actions/alunos-actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface CredenciaisWhatsappDialogProps {
  credenciais: CredenciaisGeradas | null;
  onClose: () => void;
}

export function CredenciaisWhatsappDialog({
  credenciais,
  onClose,
}: CredenciaisWhatsappDialogProps) {
  const [copiedWhatsapp, setCopiedWhatsapp] = useState(false);
  const [copiedPassword, setCopiedPassword] = useState(false);

  if (!credenciais) return null;

  const siteUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/login`
      : `${
          process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"
        }/login`;

  const mensagemWhatsapp = [
    `Olá, *${credenciais.nomeCompleto}*!`,
    credenciais.tipo === "cadastro"
      ? `Seu acesso ao *Sistema de Pagamentos da Atlética Medicina* foi criado.`
      : `Sua senha provisória no *Sistema de Pagamentos da Atlética Medicina* foi redefinida.`,
    ``,
    `*Link de acesso:* ${siteUrl}`,
    `*E-mail:* ${credenciais.email}`,
    `*Senha provisória:* ${credenciais.senhaProvisoria}`,
    ``,
    `_No primeiro login, o sistema solicitará que você escolha uma senha pessoal forte._`,
  ].join("\n");

  async function handleCopyWhatsapp() {
    await navigator.clipboard.writeText(mensagemWhatsapp);
    setCopiedWhatsapp(true);
    setTimeout(() => setCopiedWhatsapp(false), 2500);
  }

  async function handleCopyPassword() {
    if (!credenciais) return;
    await navigator.clipboard.writeText(credenciais.senhaProvisoria);
    setCopiedPassword(true);
    setTimeout(() => setCopiedPassword(false), 2500);
  }

  return (
    <Dialog open={!!credenciais} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader className="items-center text-center pr-0">
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <KeyRound className="h-6 w-6" />
          </div>
          <DialogTitle className="text-xl">
            {credenciais.tipo === "cadastro"
              ? "Aluno Cadastrado com Sucesso!"
              : "Nova Senha Provisória Gerada!"}
          </DialogTitle>
          <DialogDescription>
            Envie as credenciais abaixo para{" "}
            <strong className="text-slate-700">
              {credenciais.nomeCompleto}
            </strong>{" "}
            pelo WhatsApp.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Resumo das Credenciais */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm space-y-3">
            <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-xs font-medium text-slate-500">E-mail:</span>
              <span className="break-all font-medium text-slate-900">
                {credenciais.email}
              </span>
            </div>

            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between border-t border-slate-200/80 pt-2.5">
              <span className="text-xs font-medium text-slate-500">
                Senha Provisória:
              </span>
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-emerald-100 px-2.5 py-1 font-mono text-sm font-bold tracking-wide text-emerald-900">
                  {credenciais.senhaProvisoria}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCopyPassword}
                  className="h-8 px-2.5 text-xs"
                >
                  {copiedPassword ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Copiada
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copiar
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>

          {/* Prévia visual estilo balão de WhatsApp (em vez de bloco de código <pre>) */}
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-slate-600">
              Prévia da mensagem para o WhatsApp:
            </p>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs leading-relaxed text-slate-800 space-y-1.5 shadow-sm">
              <p>
                Olá, <strong>{credenciais.nomeCompleto}</strong>!
              </p>
              <p>
                {credenciais.tipo === "cadastro" ? (
                  <>
                    Seu acesso ao{" "}
                    <strong>Sistema de Pagamentos da Atlética Medicina</strong>{" "}
                    foi criado.
                  </>
                ) : (
                  <>
                    Sua senha provisória no{" "}
                    <strong>Sistema de Pagamentos da Atlética Medicina</strong>{" "}
                    foi redefinida.
                  </>
                )}
              </p>
              <div className="pt-1 space-y-0.5 break-all">
                <p>
                  <strong>Link de acesso:</strong> {siteUrl}
                </p>
                <p>
                  <strong>E-mail:</strong> {credenciais.email}
                </p>
                <p>
                  <strong>Senha provisória:</strong>{" "}
                  {credenciais.senhaProvisoria}
                </p>
              </div>
              <p className="pt-1 italic text-slate-600">
                No primeiro login, o sistema solicitará que você escolha uma
                senha pessoal forte.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              Por segurança, esta senha provisória{" "}
              <strong>não fica salva em texto no banco</strong> e só é exibida
              nesta janela. Se fechá-la sem copiar, basta clicar em{" "}
              <strong>Resetar Senha</strong> na linha do aluno.
            </span>
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="w-full sm:w-auto"
          >
            Fechar
          </Button>
          <Button
            type="button"
            onClick={handleCopyWhatsapp}
            className="w-full sm:flex-1"
          >
            {copiedWhatsapp ? (
              <>
                <Check className="h-4 w-4" />
                Credenciais Copiadas!
              </>
            ) : (
              <>
                <MessageCircle className="h-4 w-4" />
                Copiar Credenciais para WhatsApp
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
