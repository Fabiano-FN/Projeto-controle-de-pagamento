"use client";

import { useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  QrCode,
  Save,
  ShieldCheck,
} from "lucide-react";
import { salvarConfiguracaoPixAction } from "@/features/configuracoes/actions/configuracoes-actions";
import {
  generatePixBrCode,
  sanitizeBrCodeText,
  validateAndNormalizePixConfig,
  type TipoChavePix,
} from "@/features/configuracoes/validations/pix";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export interface ConfiguracaoPixInitial {
  tipo_chave: TipoChavePix | null;
  chave_pix: string | null;
  nome_beneficiario: string | null;
  cidade_beneficiario: string | null;
  updated_at: string | null;
}

interface ConfiguracaoPixFormProps {
  initialConfig: ConfiguracaoPixInitial;
}

const TIPO_CHAVE_OPTIONS: {
  value: TipoChavePix;
  label: string;
  placeholder: string;
  hint: string;
}[] = [
  {
    value: "cpf",
    label: "CPF",
    placeholder: "000.000.000-00",
    hint: "Salvo automaticamente com os 11 dígitos numéricos.",
  },
  {
    value: "cnpj",
    label: "CNPJ",
    placeholder: "00.000.000/0001-00",
    hint: "Salvo automaticamente com os 14 dígitos numéricos.",
  },
  {
    value: "email",
    label: "E-mail",
    placeholder: "tesouraria@atletica.com.br",
    hint: "Informe o e-mail exatamente como cadastrado na chave PIX do banco.",
  },
  {
    value: "telefone",
    label: "Telefone (Celular)",
    placeholder: "(11) 98765-4321",
    hint: "Salvo automaticamente no padrão internacional do PIX (+55DDDNUMERO).",
  },
  {
    value: "aleatoria",
    label: "Chave Aleatória (EVP / UUID)",
    placeholder: "123e4567-e89b-12d3-a456-426614174000",
    hint: "Cole a chave aleatória completa de 36 caracteres do aplicativo bancário.",
  },
];

export function ConfiguracaoPixForm({
  initialConfig,
}: ConfiguracaoPixFormProps) {
  const [tipoChave, setTipoChave] = useState<TipoChavePix>(
    initialConfig.tipo_chave ?? "email"
  );
  const [chavePix, setChavePix] = useState(initialConfig.chave_pix ?? "");
  const [nomeBeneficiario, setNomeBeneficiario] = useState(
    initialConfig.nome_beneficiario ?? ""
  );
  const [cidadeBeneficiario, setCidadeBeneficiario] = useState(
    initialConfig.cidade_beneficiario ?? ""
  );

  // Valor opcional apenas para o QR Code de Teste da tela do Tesoureiro
  const [valorTeste, setValorTeste] = useState<"1" | "livre">("1");
  const [saving, setSaving] = useState(false);
  const [copiedPayload, setCopiedPayload] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const selectedOption =
    TIPO_CHAVE_OPTIONS.find((opt) => opt.value === tipoChave) ??
    TIPO_CHAVE_OPTIONS[2];

  const nomeSanitizado = sanitizeBrCodeText(nomeBeneficiario, 25);
  const cidadeSanitizada = sanitizeBrCodeText(cidadeBeneficiario, 15);

  // Validação em tempo real para gerar o QR Code de teste
  const previewResult = useMemo(() => {
    const check = validateAndNormalizePixConfig({
      tipoChave,
      chavePix,
      nomeBeneficiario,
      cidadeBeneficiario,
    });

    if (!check.ok) {
      return { valid: false as const, reason: check.error };
    }

    const payload = generatePixBrCode({
      chavePix: check.data.chavePix,
      nomeBeneficiario: check.data.nomeBeneficiario,
      cidadeBeneficiario: check.data.cidadeBeneficiario,
      valor: valorTeste === "1" ? 1.0 : null,
      txid: "TESTEATLETICA",
    });

    return {
      valid: true as const,
      normalized: check.data,
      payload,
    };
  }, [tipoChave, chavePix, nomeBeneficiario, cidadeBeneficiario, valorTeste]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);

    const result = await salvarConfiguracaoPixAction({
      tipoChave,
      chavePix,
      nomeBeneficiario,
      cidadeBeneficiario,
    });

    setSaving(false);

    if (!result.success || !result.data) {
      setFeedback({
        type: "error",
        message: result.error ?? "Não foi possível salvar a configuração PIX.",
      });
      return;
    }

    // Atualiza os campos com os valores normalizados salvos no banco
    setChavePix(result.data.chavePix);
    setNomeBeneficiario(result.data.nomeBeneficiario);
    setCidadeBeneficiario(result.data.cidadeBeneficiario);

    setFeedback({
      type: "success",
      message:
        "Chave PIX da Atlética salva com sucesso! Aponte a câmera do app do seu banco para o QR Code ao lado para confirmar os dados.",
    });
  }

  async function handleCopyTestPayload() {
    if (!previewResult.valid) return;
    await navigator.clipboard.writeText(previewResult.payload);
    setCopiedPayload(true);
    setTimeout(() => setCopiedPayload(false), 2500);
  }

  const jaConfigurada = Boolean(
    initialConfig.chave_pix &&
      initialConfig.nome_beneficiario &&
      initialConfig.cidade_beneficiario
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            Configuração da Chave PIX
          </h2>
          <p className="text-sm text-slate-500">
            Defina a chave oficial da Atlética usada para gerar o QR Code PIX
            Estático e o &ldquo;Pix Copia e Cola&rdquo; para os alunos.
          </p>
        </div>

        <Badge variant={jaConfigurada ? "success" : "warning"}>
          {jaConfigurada ? "PIX Configurado" : "Pendente de Configuração"}
        </Badge>
      </div>

      {feedback && (
        <div
          className={`flex items-start gap-2.5 rounded-lg border p-3.5 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* Coluna Esquerda: Formulário */}
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle className="text-lg">Dados do Recebedor (BR Code)</CardTitle>
            <CardDescription>
              Estes dados são gravados na tabela única de configurações da
              Atlética e auditados a cada alteração.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="tipo-chave">Tipo de Chave PIX *</Label>
                <select
                  id="tipo-chave"
                  value={tipoChave}
                  onChange={(e) => setTipoChave(e.target.value as TipoChavePix)}
                  className="h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {TIPO_CHAVE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="chave-pix">Chave PIX *</Label>
                <Input
                  id="chave-pix"
                  placeholder={selectedOption.placeholder}
                  value={chavePix}
                  onChange={(e) => setChavePix(e.target.value)}
                  required
                />
                <p className="text-xs text-slate-500">{selectedOption.hint}</p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="nome-beneficiario">
                      Nome do Recebedor *
                    </Label>
                    <span className="text-xs text-slate-400">
                      {nomeSanitizado.length}/25
                    </span>
                  </div>
                  <Input
                    id="nome-beneficiario"
                    placeholder="Ex.: ATLETICA MEDICINA"
                    maxLength={25}
                    value={nomeBeneficiario}
                    onChange={(e) => setNomeBeneficiario(e.target.value)}
                    required
                  />
                  {nomeBeneficiario && nomeSanitizado !== nomeBeneficiario && (
                    <p className="text-[11px] text-slate-500">
                      No QR Code: <strong>{nomeSanitizado}</strong>
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="cidade-beneficiario">Cidade *</Label>
                    <span className="text-xs text-slate-400">
                      {cidadeSanitizada.length}/15
                    </span>
                  </div>
                  <Input
                    id="cidade-beneficiario"
                    placeholder="Ex.: SAO PAULO"
                    maxLength={15}
                    value={cidadeBeneficiario}
                    onChange={(e) => setCidadeBeneficiario(e.target.value)}
                    required
                  />
                  {cidadeBeneficiario &&
                    cidadeSanitizada !== cidadeBeneficiario && (
                      <p className="text-[11px] text-slate-500">
                        No QR Code: <strong>{cidadeSanitizada}</strong>
                      </p>
                    )}
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <span>
                  Pelo padrão oficial do Banco Central (EMV® BR Code), acentos e
                  cedilha são removidos automaticamente do Nome e da Cidade para
                  garantir compatibilidade com todos os bancos.
                </span>
              </div>

              <Button type="submit" disabled={saving} className="w-full sm:w-auto">
                <Save className="h-4 w-4" />
                {saving ? "Salvando..." : "Salvar Configuração PIX"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Coluna Direita: Cartão de Prévia e Teste Real */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">Prévia de Teste (QR Code)</CardTitle>
              <QrCode className="h-5 w-5 text-emerald-700" />
            </div>
            <CardDescription>
              Aponte a câmera do app do seu banco para validar se os dados da
              Atlética aparecem corretamente antes de liberar aos alunos.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="flex items-center justify-center gap-2">
              <Button
                type="button"
                variant={valorTeste === "1" ? "default" : "outline"}
                size="sm"
                onClick={() => setValorTeste("1")}
              >
                Teste R$ 1,00
              </Button>
              <Button
                type="button"
                variant={valorTeste === "livre" ? "default" : "outline"}
                size="sm"
                onClick={() => setValorTeste("livre")}
              >
                Sem valor fixo
              </Button>
            </div>

            {previewResult.valid ? (
              <div className="flex flex-col items-center space-y-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                  <QRCodeSVG
                    value={previewResult.payload}
                    size={196}
                    level="M"
                    includeMargin={false}
                  />
                </div>

                <div className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
                  <p className="text-slate-600">
                    <strong>Chave:</strong> {previewResult.normalized.chavePix}
                  </p>
                  <p className="text-slate-600">
                    <strong>Recebedor:</strong>{" "}
                    {previewResult.normalized.nomeBeneficiario}
                  </p>
                  <p className="text-slate-600">
                    <strong>Cidade:</strong>{" "}
                    {previewResult.normalized.cidadeBeneficiario}
                  </p>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={handleCopyTestPayload}
                >
                  {copiedPayload ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-600" />
                      Código BR Code Copiado!
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      Copiar Código BR Code de Teste
                    </>
                  )}
                </Button>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center text-xs text-slate-500">
                <QrCode className="mb-2 h-10 w-10 text-slate-300" />
                <p className="font-medium text-slate-600">
                  Preencha os campos válidos ao lado
                </p>
                <p className="mt-1">{previewResult.reason}</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
