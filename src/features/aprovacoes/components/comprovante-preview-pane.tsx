"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Maximize2,
  Minimize2,
  RefreshCw,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatCurrencyBRL } from "@/features/parcelas/validations/parcela";
import { formatFileSize } from "@/features/portal-aluno/utils/file-processor";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ComprovantePreviewPaneProps {
  pagamentoId: string;
  comprovantePath: string | null;
  mimeType: string | null;
  tamanhoBytes: number;
  arquivoExcluido: boolean;
  valorInformado: number;
}

export function ComprovantePreviewPane({
  pagamentoId,
  comprovantePath,
  mimeType,
  tamanhoBytes,
  arquivoExcluido,
  valorInformado,
}: ComprovantePreviewPaneProps) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const [expandedZoom, setExpandedZoom] = useState(false);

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
    setExpandedZoom(false);

    if (arquivoExcluido || !comprovantePath) {
      setSignedUrl(null);
      setDownloadUrl(null);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    void loadSignedUrl(comprovantePath, () => cancelled);

    return () => {
      cancelled = true;
    };
  }, [pagamentoId, comprovantePath, arquivoExcluido, retryToken, loadSignedUrl]);

  if (arquivoExcluido || !comprovantePath) {
    return (
      <div className="flex min-h-[280px] flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
        <FileText className="mb-2 h-8 w-8 text-slate-400" />
        <p className="font-medium text-slate-700">Arquivo indisponível</p>
        <p className="mt-1 max-w-xs text-xs text-slate-500">
          {arquivoExcluido
            ? "Este comprovante foi removido pela política de retenção de armazenamento."
            : "Nenhum arquivo de comprovante foi anexado a este envio."}
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-[360px] flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-6 text-sm text-slate-600">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-700" />
        <span>Carregando comprovante seguro...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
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
    );
  }

  if (!signedUrl) {
    return null;
  }

  const isPdf = mimeType === "application/pdf";

  if (isPdf) {
    return (
      <div className="space-y-3">
        <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-slate-100 md:block">
          <iframe
            src={signedUrl}
            title={`Comprovante PDF (${formatCurrencyBRL(valorInformado)})`}
            className="h-[520px] w-full bg-white"
          />
        </div>

        <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-5 text-center md:hidden">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-medium text-slate-900">
              Documento PDF ({formatFileSize(tamanhoBytes)})
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Abra o PDF em nova aba ou faça o download para visualizar no
              celular.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            PDF • {formatFileSize(tamanhoBytes)} • Link temporário (2 min)
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <a href={signedUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                Abrir PDF em nova aba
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
                Baixar PDF
              </a>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative overflow-auto rounded-xl border border-slate-200 bg-slate-950/5 p-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={signedUrl}
          alt={`Comprovante de ${formatCurrencyBRL(valorInformado)}`}
          className={cn(
            "mx-auto rounded object-contain transition-all",
            expandedZoom ? "max-h-none w-full" : "max-h-[500px] w-auto"
          )}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>
          Imagem WebP • {formatFileSize(tamanhoBytes)} • Link temporário (2 min)
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setExpandedZoom((prev) => !prev)}
          >
            {expandedZoom ? (
              <>
                <Minimize2 className="mr-1.5 h-3.5 w-3.5" />
                Ajustar
              </>
            ) : (
              <>
                <Maximize2 className="mr-1.5 h-3.5 w-3.5" />
                Ampliar
              </>
            )}
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href={signedUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
              Nova aba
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
  );
}
