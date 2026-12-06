/**
 * Utilitários de validação, máscara e geração de senha provisória para o módulo de Alunos.
 */

export function cleanDigits(value: string): string {
  return value.replace(/\D/g, "");
}

export function formatCPF(cpf: string | null | undefined): string {
  if (!cpf) return "—";
  const digits = cleanDigits(cpf).slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) {
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  }
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(
    6,
    9
  )}-${digits.slice(9, 11)}`;
}

/**
 * Valida se o CPF possui 11 dígitos e dígitos verificadores matemáticos válidos.
 */
export function isValidCPF(cpfRaw: string): boolean {
  const cpf = cleanDigits(cpfRaw);
  if (cpf.length !== 11) return false;

  // Rejeita CPFs com todos os dígitos iguais (ex: 111.111.111-11)
  if (/^(\d)\1{10}$/.test(cpf)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(cpf[i]) * (10 - i);
  }
  let firstVerifier = (sum * 10) % 11;
  if (firstVerifier === 10) firstVerifier = 0;
  if (firstVerifier !== Number(cpf[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += Number(cpf[i]) * (11 - i);
  }
  let secondVerifier = (sum * 10) % 11;
  if (secondVerifier === 10) secondVerifier = 0;
  if (secondVerifier !== Number(cpf[10])) return false;

  return true;
}

/**
 * Regra 3A aprovada:
 * Gera senha provisória amigável de ler/digitar no formato `Med@YYYY#X9z`
 * Sem caracteres ambíguos como 0/O ou 1/l/I.
 */
export function generateTemporaryPassword(): string {
  const year = new Date().getFullYear();
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const digits = "23456789";
  const lower = "abcdefghijkmnpqrstuvwxyz";

  const randomChar = (charset: string) => {
    const array = new Uint32Array(1);
    crypto.getRandomValues(array);
    return charset[array[0] % charset.length];
  };

  const c1 = randomChar(upper);
  const c2 = randomChar(digits);
  const c3 = randomChar(lower);

  return `Med@${year}#${c1}${c2}${c3}`;
}
