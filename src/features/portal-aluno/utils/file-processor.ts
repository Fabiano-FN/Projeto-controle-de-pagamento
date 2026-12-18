/**
 * Processamento client-side de comprovantes (Item 3.2):
 * - Imagens (JPG, PNG, WebP): redimensionadas até 1600px e comprimidas para WebP (meta <= 150 KB)
 * - PDF: validação rigorosa <= 500 KB (512.000 bytes, limite do bucket)
 * - Hash SHA-256 via Web Crypto API para detecção de comprovantes duplicados na Fase 4
 */

export const MAX_PDF_BYTES = 512_000; // 500 KB (igual ao bucket do Supabase)
export const TARGET_IMAGE_BYTES = 153_600; // 150 KB (meta da especificação)
export const MAX_IMAGE_DIMENSION = 1600;

export interface ProcessedComprovante {
  blob: Blob;
  mimeType: "image/webp" | "application/pdf";
  ext: "webp" | "pdf";
  sizeBytes: number;
  originalSizeBytes: number;
  hashSha256: string;
  fileName: string;
  previewUrl: string | null;
}

/**
 * Formata bytes em KB ou MB para feedback visual ao aluno.
 */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Retorna a data de hoje (YYYY-MM-DD) no fuso oficial de Brasília (America/Sao_Paulo),
 * alinhada com a constraint do PostgreSQL `data_pagamento <= hoje_brasilia`.
 */
export function getTodayBrasiliaISO(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * Calcula o hash SHA-256 (hexadecimal) de um File/Blob usando Web Crypto API.
 */
export async function computeSha256Hex(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
  const bytes = new Uint8Array(hashBuffer);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Não foi possível ler a imagem selecionada."));
    };
    img.src = url;
  });
}

function canvasToWebpBlob(
  canvas: HTMLCanvasElement,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Falha ao converter a imagem para WebP."));
          return;
        }
        resolve(blob);
      },
      "image/webp",
      quality
    );
  });
}

async function compressImageToWebp(file: File): Promise<Blob> {
  const img = await loadImageElement(file);

  const renderAtMaxDim = async (maxDim: number, qualities: number[]) => {
    let width = img.naturalWidth || img.width;
    let height = img.naturalHeight || img.height;

    if (width > maxDim || height > maxDim) {
      const ratio = Math.min(maxDim / width, maxDim / height);
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Seu navegador não suportou o processamento de imagem.");
    }

    ctx.drawImage(img, 0, 0, width, height);

    let lastBlob: Blob | null = null;
    for (const q of qualities) {
      const blob = await canvasToWebpBlob(canvas, q);
      lastBlob = blob;
      if (blob.size <= TARGET_IMAGE_BYTES) {
        return blob;
      }
    }
    return lastBlob!;
  };

  // 1ª tentativa: até 1600px reduzindo qualidade progressivamente para atingir <= 150 KB
  let result = await renderAtMaxDim(MAX_IMAGE_DIMENSION, [
    0.84, 0.72, 0.6, 0.48, 0.36,
  ]);

  // 2ª tentativa (fallback para prints muito densos): reduz para 1100px
  if (result.size > TARGET_IMAGE_BYTES) {
    result = await renderAtMaxDim(1100, [0.65, 0.5, 0.35]);
  }

  if (result.size > MAX_PDF_BYTES) {
    throw new Error(
      "A imagem ficou acima do limite de 500 KB mesmo após compressão. Tente enviar um print da tela do comprovante."
    );
  }

  return result;
}

/**
 * Valida e processa o comprovante escolhido pelo aluno (Imagem -> WebP ou PDF <= 500 KB).
 */
export async function processComprovanteFile(
  file: File
): Promise<ProcessedComprovante> {
  if (!file || file.size === 0) {
    throw new Error("Arquivo vazio ou inválido.");
  }

  const hashSha256 = await computeSha256Hex(file);

  // Caso 1: PDF
  if (
    file.type === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf")
  ) {
    if (file.size > MAX_PDF_BYTES) {
      throw new Error(
        `O PDF selecionado tem ${formatFileSize(
          file.size
        )}, acima do limite de 500 KB. Envie um print (imagem) do comprovante ou um PDF menor.`
      );
    }

    return {
      blob: file,
      mimeType: "application/pdf",
      ext: "pdf",
      sizeBytes: file.size,
      originalSizeBytes: file.size,
      hashSha256,
      fileName: file.name,
      previewUrl: null,
    };
  }

  // Caso 2: Imagem (JPG, PNG, WebP)
  if (file.type.startsWith("image/")) {
    const compressedBlob = await compressImageToWebp(file);
    const previewUrl = URL.createObjectURL(compressedBlob);

    return {
      blob: compressedBlob,
      mimeType: "image/webp",
      ext: "webp",
      sizeBytes: compressedBlob.size,
      originalSizeBytes: file.size,
      hashSha256,
      fileName: file.name,
      previewUrl,
    };
  }

  throw new Error(
    "Formato não suportado. Envie uma imagem (JPG, PNG, WebP) ou um arquivo PDF."
  );
}
