import { cleanDigits, isValidCPF } from "@/features/alunos/validations/aluno";

export type TipoChavePix = "cpf" | "cnpj" | "email" | "telefone" | "aleatoria";

export interface PixConfigInput {
  tipoChave: TipoChavePix;
  chavePix: string;
  nomeBeneficiario: string;
  cidadeBeneficiario: string;
}

export interface PixConfigNormalized {
  tipoChave: TipoChavePix;
  chavePix: string;
  nomeBeneficiario: string;
  cidadeBeneficiario: string;
}

/**
 * Valida CNPJ (14 dígitos + dígitos verificadores).
 */
export function isValidCNPJ(cnpjRaw: string): boolean {
  const cnpj = cleanDigits(cnpjRaw);
  if (cnpj.length !== 14) return false;
  if (/^(\d)\1{13}$/.test(cnpj)) return false;

  const calcDigit = (base: string, weights: number[]) => {
    const sum = weights.reduce(
      (acc, weight, idx) => acc + Number(base[idx]) * weight,
      0
    );
    const mod = sum % 11;
    return mod < 2 ? 0 : 11 - mod;
  };

  const d1 = calcDigit(cnpj.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  if (d1 !== Number(cnpj[12])) return false;

  const d2 = calcDigit(
    cnpj.slice(0, 13),
    [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
  );
  return d2 === Number(cnpj[13]);
}

/**
 * Remove acentos/cedilha, mantém apenas ASCII seguro para o padrão EMV® BR Code
 * e corta no limite oficial do Banco Central (25 chars nome, 15 chars cidade).
 */
export function sanitizeBrCodeText(text: string, maxLength: number): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9 .\-/]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase()
    .slice(0, maxLength);
}

/**
 * Sanitiza o txid do PIX Estático (alfanumérico até 25 chars; fallback "***").
 */
export function sanitizeTxid(txid?: string): string {
  if (!txid) return "***";
  const cleaned = txid
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase()
    .slice(0, 25);
  return cleaned.length > 0 ? cleaned : "***";
}

/**
 * Valida e normaliza a Chave PIX conforme o tipo selecionado pelo Tesoureiro.
 */
export function validateAndNormalizePixConfig(
  input: PixConfigInput
): { ok: true; data: PixConfigNormalized } | { ok: false; error: string } {
  const tiposValidos: TipoChavePix[] = [
    "cpf",
    "cnpj",
    "email",
    "telefone",
    "aleatoria",
  ];

  if (!tiposValidos.includes(input.tipoChave)) {
    return { ok: false, error: "Selecione um tipo de chave PIX válido." };
  }

  const rawKey = input.chavePix.trim();
  let normalizedKey = "";

  switch (input.tipoChave) {
    case "cpf": {
      const digits = cleanDigits(rawKey);
      if (!isValidCPF(digits)) {
        return {
          ok: false,
          error: "CPF inválido. Informe um CPF válido com 11 dígitos.",
        };
      }
      normalizedKey = digits;
      break;
    }

    case "cnpj": {
      const digits = cleanDigits(rawKey);
      if (!isValidCNPJ(digits)) {
        return {
          ok: false,
          error: "CNPJ inválido. Informe um CNPJ válido com 14 dígitos.",
        };
      }
      normalizedKey = digits;
      break;
    }

    case "email": {
      const email = rawKey.toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 77) {
        return {
          ok: false,
          error: "Informe um endereço de e-mail válido (máx. 77 caracteres).",
        };
      }
      normalizedKey = email;
      break;
    }

    case "telefone": {
      let digits = cleanDigits(rawKey);
      // Remove prefixo 55 se o usuário já incluiu (+55...)
      if (digits.length >= 12 && digits.startsWith("55")) {
        digits = digits.slice(2);
      }
      if (digits.length !== 10 && digits.length !== 11) {
        return {
          ok: false,
          error:
            "Telefone inválido. Informe DDD + número (ex.: (11) 98765-4321).",
        };
      }
      normalizedKey = `+55${digits}`;
      break;
    }

    case "aleatoria": {
      const uuid = rawKey.toLowerCase();
      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
          uuid
        )
      ) {
        return {
          ok: false,
          error:
            "Chave aleatória inválida. Deve estar no formato UUID (ex.: 123e4567-e89b-12d3-a456-426614174000).",
        };
      }
      normalizedKey = uuid;
      break;
    }
  }

  const nomeBeneficiario = sanitizeBrCodeText(input.nomeBeneficiario, 25);
  if (nomeBeneficiario.length < 2) {
    return {
      ok: false,
      error: "Informe o nome do recebedor (entre 2 e 25 caracteres).",
    };
  }

  const cidadeBeneficiario = sanitizeBrCodeText(input.cidadeBeneficiario, 15);
  if (cidadeBeneficiario.length < 2) {
    return {
      ok: false,
      error: "Informe a cidade do recebedor (entre 2 e 15 caracteres).",
    };
  }

  return {
    ok: true,
    data: {
      tipoChave: input.tipoChave,
      chavePix: normalizedKey,
      nomeBeneficiario,
      cidadeBeneficiario,
    },
  };
}

/**
 * Monta um campo TLV (Tag-Length-Value) no padrão EMV® QRCPS-MPM.
 */
function tlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, "0");
  return `${id}${len}${value}`;
}

/**
 * Calcula o checksum CRC-16/CCITT-FALSE (polinômio 0x1021, inicial 0xFFFF)
 * exigido pelo Manual de Padrões para Iniciação do Pix do Banco Central.
 */
export function computeCrc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/**
 * Gera o payload completo do PIX Estático (BR Code / "Pix Copia e Cola")
 * 100% local e auditável, seguindo a especificação do Banco Central do Brasil.
 */
export function generatePixBrCode(params: {
  chavePix: string;
  nomeBeneficiario: string;
  cidadeBeneficiario: string;
  valor?: number | null;
  txid?: string;
}): string {
  const merchantAccountInfo =
    tlv("00", "br.gov.bcb.pix") + tlv("01", params.chavePix.trim());

  const nome = sanitizeBrCodeText(params.nomeBeneficiario, 25) || "ATLETICA";
  const cidade = sanitizeBrCodeText(params.cidadeBeneficiario, 15) || "BRASIL";
  const txid = sanitizeTxid(params.txid);

  let payload = "";
  payload += tlv("00", "01"); // Payload Format Indicator
  payload += tlv("26", merchantAccountInfo); // Merchant Account Information (PIX)
  payload += tlv("52", "0000"); // Merchant Category Code
  payload += tlv("53", "986"); // Transaction Currency (BRL)

  if (
    params.valor !== undefined &&
    params.valor !== null &&
    Number.isFinite(params.valor) &&
    params.valor > 0
  ) {
    payload += tlv("54", Number(params.valor).toFixed(2));
  }

  payload += tlv("58", "BR"); // Country Code
  payload += tlv("59", nome); // Merchant Name (<= 25 ASCII)
  payload += tlv("60", cidade); // Merchant City (<= 15 ASCII)
  payload += tlv("62", tlv("05", txid)); // Additional Data Field Template (txid)
  payload += "6304"; // CRC16 Tag + Length

  const crc = computeCrc16Ccitt(payload);
  return `${payload}${crc}`;
}
