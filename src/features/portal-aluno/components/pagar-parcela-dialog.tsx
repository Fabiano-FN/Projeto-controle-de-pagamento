"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  FileText,
  Image as ImageIcon,
  Info,
  QrCode,
  Send,
  Upload,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { generatePixBrCode } from "@/features/configuracoes/validations/pix";
import {
  formatCurrencyBRL,
  formatMesReferencia,
  parseCurrencyInput,
} from "@/features/parcelas/validations/parcela";
import {
  formatFileSize,
  getTodayBrasiliaISO,
  processComprovanteFile,
  type ProcessedComprovante,
} from "@/features/portal-aluno/utils/file-processor";
import { type AlunoParcelaItem } from "@/features/portal-aluno/components/aluno-dashboard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface PixAtleticaConfig {
  chave_pix: string | null;
  nome_beneficiario: string | null;
  cidade_beneficiario: string | null;
}

interface PagarParcelaDialogProps {
  parcela: AlunoParcelaItem | null;
  alunoId: string;
  saldoCredito: number;
  pixConfig: PixAtleticaConfig;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export function PagarParcelaDialog({
  parcela,
  alunoId,
  saldoCredito,
  pixConfig,
  onClose,
  onSuccess,
}: PagarParcelaDialogProps) {
  const router = useRouter();

  const [step, setStep] = useState<1 | 2>(1);
  const [valorStr, setValorStr] = useState("");
  const [dataPagamento, setDataPagamento] = useState(getTodayBrasiliaISO());
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);

  // Estado do arquivo de comprovante
  const [processingFile, setProcessingFile] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [comprovante, setComprovante] = useState<ProcessedComprovante | null>(
    null
  );

  // Envio
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const todayISO = getTodayBrasiliaISO();

  // Reseta o modal sempre que abrir uma nova parcela
  useEffect(() => {
    if (parcela) {
      setStep(1);
      setValorStr(Number(parcela.valor_pendente).toFixed(2).replace(".", ","));
      setDataPagamento(getTodayBrasiliaISO());
      setCopiedCode(false);
      setCopiedKey(false);
      setFileError(null);
      setSubmitError(null);
      setComprovante((prev) => {
        if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
        return null;
      });
    }
  }, [parcela]);

  // Limpa previewUrl ao desmontar
  useEffect(() => {
    return () => {
      if (comprovante?.previewUrl) {
        URL.revokeObjectURL(comprovante.previewUrl);
      }
    };
  }, [comprovante]);

  const valorNumero = parseCurrencyInput(valorStr);
  const valorValido = Number.isFinite(valorNumero) && valorNumero > 0;

  const pixConfigurado = Boolean(
    pixConfig.chave_pix &&
      pixConfig.nome_beneficiario &&
      pixConfig.cidade_beneficiario
  );

  const txid = useMemo(() => {
    if (!parcela) return "ATLETICA";
    const mesLimpo = parcela.mes_referencia.replace(/\D/g, "");
    return `ATLETICA${mesLimpo}`;
  }, [parcela]);

  const brCodePayload = useMemo(() => {
    if (!pixConfigurado || !valorValido || !parcela) return null;
    return generatePixBrCode({
      chavePix: pixConfig.chave_pix!,
      nomeBeneficiario: pixConfig.nome_beneficiario!,
      cidadeBeneficiario: pixConfig.cidade_beneficiario!,
      valor: valorNumero,
      txid,
    });
  }, [pixConfigurado, pixConfig, valorValido, valorNumero, parcela, txid]);

  if (!parcela) return null;

  const isTerceiroPagamentoMenor =
    valorValido &&
    parcela.qtd_alocacoes === 2 &&
    valorNumero < Number(parcela.valor_pendente);

  const isPagamentoExcedente =
    valorValido && valorNumero > Number(parcela.valor_pendente);

  async function handleCopyCode() {
    if (!brCodePayload) return;
    await navigator.clipboard.writeText(brCodePayload);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2500);
  }

  async function handleCopyKey() {
    if (!pixConfig.chave_pix) return;
    await navigator.clipboard.writeText(pixConfig.chave_pix);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2500);
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setFileError(null);
    setSubmitError(null);

    if (!file) return;

    setProcessingFile(true);
    try {
      const processed = await processComprovanteFile(file);
      setComprovante((prev) => {
        if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
        return processed;
      });
    } catch (err) {
      setFileError(
        err instanceof Error
          ? err.message
          : "Não foi possível processar o arquivo."
      );
      setComprovante((prev) => {
        if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
        return null;
      });
    } finally {
      setProcessingFile(false);
    }
  }

  async function handleEnviarComprovante(e: React.FormEvent) {
    e.preventDefault();
    if (!parcela || !valorValido || !comprovante) return;

    if (!dataPagamento || dataPagamento > todayISO) {
      setSubmitError("A data do pagamento não pode ser futura.");
      return;
    }

    setSubmitError(null);
    setSubmitting(true);

    const supabase = createClient();
    const pagamentoId = crypto.randomUUID();
    const anoMes = dataPagamento.slice(0, 7); // YYYY-MM
    const storagePath = `${anoMes}/${alunoId}/${pagamentoId}.${comprovante.ext}`;

    // 1. Upload direto do navegador para o bucket privado "comprovantes" (RLS protege a pasta do aluno)
    const { error: uploadError } = await supabase.storage
      .from("comprovantes")
      .upload(storagePath, comprovante.blob, {
        contentType: comprovante.mimeType,
        upsert: false,
      });

    if (uploadError) {
      setSubmitting(false);
      setSubmitError(
        `Erro ao enviar o arquivo do comprovante: ${uploadError.message}`
      );
      return;
    }

    // 2. Registra o pagamento em `public.pagamentos` com status 'aguardando'
    const { error: insertError } = await supabase.from("pagamentos").insert({
      id: pagamentoId,
      aluno_id: alunoId,
      parcela_alvo_inicial_id: parcela.id,
      valor_informado: valorNumero,
      data_pagamento: dataPagamento,
      comprovante_path: storagePath,
      comprovante_mime_type: comprovante.mimeType,
      comprovante_tamanho_bytes: comprovante.sizeBytes,
      comprovante_hash: comprovante.hashSha256,
      arquivo_excluido: false,
      status_validacao: "aguardando",
    });

    setSubmitting(false);

    if (insertError) {
      const msg = insertError.message.toLowerCase();
      if (
        msg.includes("aguardando") ||
        msg.includes("pagamentos_um_aguardando_por_aluno_idx")
      ) {
        setSubmitError(
          "Você já possui um comprovante aguardando aprovação da Tesouraria. Aguarde a avaliação antes de enviar outro."
        );
      } else if (msg.includes("3 pagamentos")) {
        setSubmitError(
          "Esta parcela já atingiu o limite máximo de 3 pagamentos."
        );
      } else {
        setSubmitError(
          `Não foi possível registrar o pagamento: ${insertError.message}`
        );
      }
      return;
    }

    onClose();
    onSuccess(
      `Comprovante de ${formatCurrencyBRL(
        valorNumero
      )} enviado com sucesso! Agora ele está em análise pela Tesouraria.`
    );
    router.refresh();
  }

  return (
    <Dialog open={!!parcela} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-emerald-700" />
            {step === 1
              ? "Pagar Parcela via PIX"
              : "Anexar Comprovante do PIX"}
          </DialogTitle>
          <DialogDescription>
            <strong>{parcela.descricao}</strong> (
            {formatMesReferencia(parcela.mes_referencia)}) • Restante:{" "}
            <strong>{formatCurrencyBRL(parcela.valor_pendente)}</strong>
          </DialogDescription>
        </DialogHeader>

        {/* Indicador de passos */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div
            className={`rounded-lg border px-3 py-2 text-center font-medium ${
              step === 1
                ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                : "border-slate-200 bg-slate-50 text-slate-500"
            }`}
          >
            1. Gerar PIX Estático
          </div>
          <div
            className={`rounded-lg border px-3 py-2 text-center font-medium ${
              step === 2
                ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                : "border-slate-200 bg-slate-50 text-slate-500"
            }`}
          >
            2. Enviar Comprovante
          </div>
        </div>

        {step === 1 ? (
          <div className="space-y-4">
            {/* Valor a pagar */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="valor-pix">Valor que você vai pagar (R$)</Label>
                <button
                  type="button"
                  onClick={() =>
                    setValorStr(
                      Number(parcela.valor_pendente)
                        .toFixed(2)
                        .replace(".", ",")
                    )
                  }
                  className="text-xs font-medium text-emerald-700 hover:underline"
                >
                  Usar valor restante
                </button>
              </div>
              <Input
                id="valor-pix"
                inputMode="decimal"
                placeholder="100,00"
                value={valorStr}
                onChange={(e) => setValorStr(e.target.value)}
              />
              <p className="text-[11px] text-slate-500">
                Tentativa {parcela.qtd_alocacoes + 1} de 3 nesta parcela. Você
                pode pagar o valor total ou parcial.
              </p>
            </div>

            {/* Avisos inteligentes das regras financeiras */}
            {saldoCredito < 0 && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-900">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>
                  Você possui saldo negativo anterior de{" "}
                  <strong>{formatCurrencyBRL(saldoCredito)}</strong>. Quando
                  este pagamento for aprovado, ele quitará esse saldo negativo
                  primeiro e o restante abaterá esta parcela.
                </span>
              </div>
            )}

            {isTerceiroPagamentoMenor && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  <strong>Atenção (3º pagamento):</strong> este valor é menor
                  que o restante ({formatCurrencyBRL(parcela.valor_pendente)}).
                  Após aprovação, a parcela será encerrada e a diferença de{" "}
                  <strong>
                    {formatCurrencyBRL(
                      Number(parcela.valor_pendente) - valorNumero
                    )}
                  </strong>{" "}
                  será lançada como <strong>saldo negativo</strong>.
                </span>
              </div>
            )}

            {isPagamentoExcedente && (
              <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-900">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <span>
                  O excedente de{" "}
                  <strong>
                    {formatCurrencyBRL(
                      valorNumero - Number(parcela.valor_pendente)
                    )}
                  </strong>{" "}
                  será aplicado automaticamente nas suas próximas parcelas em
                  aberto ou guardado como saldo positivo.
                </span>
              </div>
            )}

            {/* QR Code PIX Estático */}
            {pixConfigurado && brCodePayload ? (
              <div className="flex flex-col items-center space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                  <QRCodeSVG
                    value={brCodePayload}
                    size={180}
                    level="M"
                    includeMargin={false}
                  />
                </div>

                <div className="text-center text-xs text-slate-600">
                  <p className="font-semibold text-slate-800">
                    {pixConfig.nome_beneficiario} •{" "}
                    {pixConfig.cidade_beneficiario}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Identificador (txid): <code>{txid}</code>
                  </p>
                </div>

                <div className="flex w-full flex-col gap-2 sm:flex-row">
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    className="w-full sm:flex-1"
                    onClick={handleCopyCode}
                  >
                    {copiedCode ? (
                      <>
                        <Check className="h-4 w-4" />
                        Código PIX Copiado!
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        Pix Copia e Cola
                      </>
                    )}
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full sm:w-auto"
                    onClick={handleCopyKey}
                  >
                    {copiedKey ? (
                      <>
                        <Check className="h-4 w-4 text-emerald-600" />
                        Chave Copiada
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        Copiar Chave PIX
                      </>
                    )}
                  </Button>
                </div>
              </div>
            ) : !pixConfigurado ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                A Tesouraria ainda não configurou a Chave PIX oficial no
                sistema. Se você já realizou o pagamento, avance para anexar o
                comprovante.
              </div>
            ) : (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                Informe um valor maior que zero para gerar o QR Code PIX.
              </div>
            )}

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
                disabled={!valorValido}
                onClick={() => setStep(2)}
                className="w-full sm:flex-1"
              >
                Já fiz o PIX — Anexar Comprovante
                <ArrowRight className="h-4 w-4" />
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form onSubmit={handleEnviarComprovante} className="space-y-4">
            {submitError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm">
              <span className="text-slate-600">Valor informado do PIX:</span>
              <strong className="text-base text-emerald-800">
                {formatCurrencyBRL(valorNumero)}
              </strong>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="data-pag">Data em que fez o PIX *</Label>
              <Input
                id="data-pag"
                type="date"
                max={todayISO}
                value={dataPagamento}
                onChange={(e) => setDataPagamento(e.target.value)}
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="arquivo-comprovante">
                Comprovante (Imagem JPG/PNG/WebP ou PDF até 500 KB) *
              </Label>

              <label
                htmlFor="arquivo-comprovante"
                className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-5 text-center transition-colors hover:border-emerald-500 hover:bg-emerald-50/40"
              >
                <Upload className="mb-1.5 h-6 w-6 text-emerald-700" />
                <span className="text-sm font-medium text-slate-800">
                  {processingFile
                    ? "Otimizando imagem para WebP..."
                    : comprovante
                    ? "Trocar arquivo selecionado"
                    : "Toque para escolher o comprovante"}
                </span>
                <span className="mt-0.5 text-[11px] text-slate-500">
                  Imagens são comprimidas automaticamente no seu celular (≤ 150
                  KB)
                </span>
                <input
                  id="arquivo-comprovante"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              {fileError && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{fileError}</span>
                </div>
              )}

              {comprovante && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs">
                  <div className="flex items-center gap-3">
                    {comprovante.previewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={comprovante.previewUrl}
                        alt="Prévia do comprovante"
                        className="h-14 w-14 shrink-0 rounded-md border border-slate-200 object-cover bg-white"
                      />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-red-600">
                        <FileText className="h-7 w-7" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="truncate font-semibold text-slate-900">
                        {comprovante.fileName}
                      </p>
                      <p className="flex items-center gap-1 text-emerald-800">
                        {comprovante.mimeType === "image/webp" ? (
                          <>
                            <ImageIcon className="h-3.5 w-3.5" />
                            WebP otimizado:{" "}
                            <strong>
                              {formatFileSize(comprovante.sizeBytes)}
                            </strong>
                            {comprovante.originalSizeBytes >
                              comprovante.sizeBytes && (
                              <span className="text-slate-500">
                                (era{" "}
                                {formatFileSize(comprovante.originalSizeBytes)})
                              </span>
                            )}
                          </>
                        ) : (
                          <>
                            <FileText className="h-3.5 w-3.5" />
                            PDF validado:{" "}
                            <strong>
                              {formatFileSize(comprovante.sizeBytes)}
                            </strong>
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep(1)}
                disabled={submitting}
                className="w-full sm:w-auto"
              >
                <ArrowLeft className="h-4 w-4" />
                Voltar ao PIX
              </Button>
              <Button
                type="submit"
                disabled={!comprovante || processingFile || submitting}
                className="w-full sm:flex-1"
              >
                <Send className="h-4 w-4" />
                {submitting
                  ? "Enviando comprovante..."
                  : "Enviar para Aprovação"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
