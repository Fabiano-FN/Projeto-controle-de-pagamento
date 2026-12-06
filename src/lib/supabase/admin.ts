import { createClient as createSupabaseClient } from "@supabase/supabase-js";

/**
 * Cliente administrativo do Supabase (Server-Only).
 * Utiliza a SUPABASE_SERVICE_ROLE_KEY para operações exclusivas do Tesoureiro no servidor:
 * - Criar usuário no Supabase Auth com email_confirm: true
 * - Resetar senha provisória do aluno em 1 clique
 * - Gravar logs de auditoria administrativa
 *
 * NUNCA importe este arquivo em componentes Client ("use client").
 */
export function createAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "Configuração ausente: NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY não definida no .env.local."
    );
  }

  return createSupabaseClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
