/**
 * Utilitários de formatação e validação para o módulo de Parcelas.
 */

const MESES_PT_BR = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

/**
 * Converte "2026-12" em "Dezembro/2026".
 */
export function formatMesReferencia(mesRef: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(mesRef);
  if (!match) return mesRef;
  const ano = match[1];
  const mesIndex = Number(match[2]) - 1;
  if (mesIndex < 0 || mesIndex > 11) return mesRef;
  return `${MESES_PT_BR[mesIndex]}/${ano}`;
}

/**
 * Sugere uma descrição padrão com base no mês de referência (ex: "Mensalidade Dezembro/2026").
 */
export function suggestDescricaoForMes(mesRef: string): string {
  return `Mensalidade ${formatMesReferencia(mesRef)}`;
}

/**
 * Formata uma data ISO "YYYY-MM-DD" para "DD/MM/YYYY" sem sofrer deslocamento de fuso horário.
 */
export function formatDateBR(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/**
 * Formata valor numérico para Real Brasileiro (BRL).
 */
export function formatCurrencyBRL(value: number): string {
  return Number(value ?? 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

/**
 * Converte string digitada (ex: "100,50" ou "100.50") em número com 2 casas decimais.
 */
export function parseCurrencyInput(raw: string): number {
  const normalized = raw
    .trim()
    .replace(/R\$\s*/gi, "")
    .replace(/\./g, "")
    .replace(",", ".");
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return NaN;
  return Math.round(parsed * 100) / 100;
}

/**
 * Retorna o mês atual no formato "YYYY-MM".
 */
export function getCurrentYearMonth(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

/**
 * Retorna uma data sugerida de vencimento (dia 10 do mês de referência).
 */
export function getDefaultDueDateForMes(mesRef: string): string {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mesRef)) {
    return `${getCurrentYearMonth()}-10`;
  }
  return `${mesRef}-10`;
}
