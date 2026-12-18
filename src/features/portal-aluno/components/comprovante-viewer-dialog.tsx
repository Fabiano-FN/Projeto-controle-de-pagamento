"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  formatCurrencyBRL,
  formatDateBR,
} from "@/features/parcelas/validations/parcela";
import { formatFileSize } from "@/features/portal-aluno/utils/file-processor";
import { type MeuComprovanteItem } from "@/features/portal-aluno/components/meus-comprovantes-list";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface ComprovanteViewerDialogProps {
  comprovante: MeuComprovanteItem | null;
  onClose: () => void;
}

const STATUS_BADGE_MAP: Record<
  MeuComprovanteItem["status_validacao"],
  { label: string; variant: "warning" | "success" | "destructive" }
> = {
  aguardando: { label: "Em análise", variant: "warning" },
  aprovado: { label: "Aprovado", variant: "success" },
  recusado: { label: "Recusado", variant: "destructive" },
};

export function ComprovanteViewerDialog({
  comprovante,
  onClose,
}: ComprovanteViewerDialogProps) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const loadSignedUrl = useCallback(
    async (path: string, isCancelled: () => boolean) => {
      setLoading(true);
      setError(null);
      setSignedUrl(null);
      setDownloadUrl(null);

      const supabase = createClient();
      const [viewRes, downloadRes] = await Promise.all([
        supabase.storage.from("comprovantes").createSignedUrl(path, 120),
        supabase.storage
          .from("comprovantes")
          .createSignedUrl(path, 120, { download: true }),
      ]);

      if (isCancelled()) return;

      setLoading(false);

      if (viewRes.error || !viewRes.data?.signedUrl) {
        setError(
          viewRes.error?.message ||
            "Não foi possível gerar o link temporário do comprovante."
        );
        return;
      }

      setSignedUrl(viewRes.data.signedUrl);
      setDownloadUrl(downloadRes.data?.signedUrl ?? viewRes.data.signedUrl);
    },
    []
  );

  useEffect(() => {
    if (!comprovante || comprovante.arquivo_excluido) {
      setSignedUrl(null);
      setDownloadUrl(null);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    void loadSignedUrl(comprovante.comprovante_path, () => cancelled);

    return () => {
      cancelled = true;
    };
  }, [comprovante, retryToken, loadSignedUrl]);

  if (!comprovante) return null;

  const isPdf = comprovante.comprovante_mime_type === "application/pdf";
  const statusInfo = STATUS_BADGE_MAP[comprovante.status_validacao];

  return (
    <Dialog open={Boolean(comprovante)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle className="text-lg">Comprovante enviado</DialogTitle>
            <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>
          </div>
          <DialogDescription>
            Valor informado:{" "}
            <strong className="text-slate-800">
              {formatCurrencyBRL(comprovante.valor_informado)}
            </strong>{" "}
            • Data do pagamento:{" "}
            <strong className="text-slate-800">
              {formatDateBR(comprovante.data_pagamento)}
            </strong>
          </DialogDescription>
        </DialogHeader>

        {comprovante.arquivo_excluido ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
            Este arquivo foi removido pela política de retenção de armazenamento.
            O registro financeiro permanece intacto.
          </div>
        ) : loading ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-slate-200 bg-slate-50 py-12 text-sm text-slate-600">
            <Loader2 className="h-6 w-6 animate-spin text-emerald-700" />
            <span>Gerando acesso seguro ao comprovante...</span>
          </div>
        ) : error ? (
          <div className="space-y-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setRetryToken((t) => t + 1)}
            >
              <RefreshCw className="mr-2 h-3.5 w-3.5" />
              Tentar novamente
            </Button>
          </div>
        ) : signedUrl ? (
          isPdf ? (
            <div className="flex flex-col items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 p-6 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <FileText className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-900">
                  Documento PDF ({formatFileSize(comprovante.comprovante_tamanho_bytes)})
                </p>
                <p className="text-xs text-slate-500">
                  Para melhor visualização e zoom no celular, abra o PDF no
                  visualizador do seu navegador ou faça o download.
                </p>
              </div>
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                <Button asChild className="bg-emerald-700 hover:bg-emerald-800">
                  <a
                    href={signedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink className="mr-2 h-4 w-4" />
                    Abrir PDF em nova aba
                  </a>
                </Button>
                <Button asChild variant="outline">
                  <a
                    href={downloadUrl ?? signedUrl}
                    download
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Download className="mr-2 h-4 w-4" />
                    Baixar PDF
                  </a>
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-950/5 p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={signedUrl}
                  alt={`Comprovante de ${formatCurrencyBRL(comprovante.valor_informado)}`}
                  className="mx-auto max-h-[60vh] w-auto rounded object-contain"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>
                  Imagem WebP •{" "}
                  {formatFileSize(comprovante.comprovante_tamanho_bytes)} • Link
                  temporário (2 min)
                </span>
                <div className="flex items-center gap-2">
                  <Button asChild variant="outline" size="sm">
                    <a
                      href={signedUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                      Abrir em nova aba
                    </a>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <a
                      href={downloadUrl ?? signedUrl}
                      download
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Download className="mr-1.5 h-3.5 w-3.5" />
                      Baixar
                    </a>
                  </Button>
                </div>
              </div>
            </div>
          )
        ) : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
