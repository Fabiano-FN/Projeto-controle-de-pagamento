/**
 * Utilitários de formatação, cálculo de calendário (carnê) e validação para o módulo de Parcelas.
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
 * Soma `offset` meses a uma string "YYYY-MM" (ex: "2026-12" + 1 -> "2027-01").
 */
export function addMonthsToYearMonth(mesRef: string, offset: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(mesRef);
  if (!match) return mesRef;
  const totalMonths = Number(match[1]) * 12 + (Number(match[2]) - 1) + offset;
  const year = Math.floor(totalMonths / 12);
  const month = (totalMonths % 12) + 1;
  return `${year}-${String(month).padStart(2, "0")}`;
}

/**
 * Constrói uma data "YYYY-MM-DD" válida para um mês e dia desejados,
 * ajustando automaticamente caso o mês tenha menos dias (ex: dia 31 em fevereiro -> 28/29).
 */
export function buildDueDateForMes(mesRef: string, desiredDay: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(mesRef);
  if (!match) return `${mesRef}-10`;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const lastDayOfMonth = new Date(year, month, 0).getDate();
  const safeDay = Math.min(Math.max(1, desiredDay), lastDayOfMonth);
  return `${year}-${String(month).padStart(2, "0")}-${String(safeDay).padStart(
    2,
    "0"
  )}`;
}

/**
 * Adapta a descrição para cada mês de um carnê:
 * - Se totalMeses === 1: mantém a descrição exata.
 * - Se totalMeses > 1 e a descrição contém o nome do mês inicial (ex: "Mensalidade Dezembro/2026"),
 *   substitui pelo mês correspondente ("Mensalidade Janeiro/2027").
 * - Caso contrário, anexa " — Mês/Ano" (ex: "Taxa Academia — Janeiro/2027").
 */
export function buildDescricaoParaMes(
  descricaoBase: string,
  mesInicial: string,
  mesAtual: string,
  totalMeses: number
): string {
  const trimmed = descricaoBase.trim();
  if (totalMeses <= 1) return trimmed;

  const labelInicial = formatMesReferencia(mesInicial);
  const labelAtual = formatMesReferencia(mesAtual);

  if (trimmed.toLowerCase().includes(labelInicial.toLowerCase())) {
    const regex = new RegExp(
      labelInicial.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      "gi"
    );
    return trimmed.replace(regex, labelAtual);
  }

  return `${trimmed} — ${labelAtual}`;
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
