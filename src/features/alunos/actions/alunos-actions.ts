"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  cleanDigits,
  generateTemporaryPassword,
  isValidCPF,
} from "@/features/alunos/validations/aluno";

export interface CredenciaisGeradas {
  nomeCompleto: string;
  email: string;
  senhaProvisoria: string;
  tipo: "cadastro" | "reset";
}

export interface ActionResult<T = undefined> {
  success: boolean;
  error?: string;
  data?: T;
}

/**
 * Verifica se quem está executando a Server Action é um Tesoureiro (admin) ativo.
 */
async function requireAdmin(): Promise<
  | { ok: true; adminId: string }
  | { ok: false; error: string }
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Sessão expirada. Faça login novamente." };
  }

  const { data: perfil } = await supabase
    .from("perfis")
    .select("role, ativo")
    .eq("id", user.id)
    .single();

  if (!perfil || perfil.role !== "admin" || !perfil.ativo) {
    return {
      ok: false,
      error: "Acesso negado: apenas o Tesoureiro pode realizar esta operação.",
    };
  }

  return { ok: true, adminId: user.id };
}

/**
 * 1. Cadastra um novo aluno individualmente (Item 2.1):
 * - Cria o usuário no Supabase Auth com email_confirm: true e senha provisória (Regra 3A)
 * - O trigger `on_auth_user_created` cria a linha em `public.perfis` com `precisa_trocar_senha = true`
 * - Registra log de auditoria `CADASTRO_ALUNO`
 * - Retorna as credenciais geradas para o card de cópia do WhatsApp
 */
export async function cadastrarAlunoAction(input: {
  nomeCompleto: string;
  cpf: string;
  email: string;
  matriculaOuTurma: string;
}): Promise<ActionResult<CredenciaisGeradas>> {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) {
    return { success: false, error: authCheck.error };
  }

  const nomeCompleto = input.nomeCompleto.trim();
  const email = input.email.trim().toLowerCase();
  const cpfLimpo = cleanDigits(input.cpf);
  const matriculaOuTurma = input.matriculaOuTurma.trim();

  if (nomeCompleto.length < 3) {
    return {
      success: false,
      error: "Informe o nome completo do aluno (mínimo de 3 caracteres).",
    };
  }

  if (!isValidCPF(cpfLimpo)) {
    return {
      success: false,
      error: "CPF inválido. Verifique os 11 dígitos informados.",
    };
  }

  if (!email.includes("@")) {
    return {
      success: false,
      error: "Informe um endereço de e-mail válido.",
    };
  }

  const adminClient = createAdminClient();

  // Verifica se já existe aluno com o mesmo CPF ou E-mail
  const { data: existente } = await adminClient
    .from("perfis")
    .select("id, cpf, email")
    .or(`cpf.eq.${cpfLimpo},email.eq.${email}`)
    .maybeSingle();

  if (existente) {
    if (existente.cpf === cpfLimpo) {
      return {
        success: false,
        error: "Já existe um usuário cadastrado com este CPF.",
      };
    }
    return {
      success: false,
      error: "Já existe um usuário cadastrado com este e-mail.",
    };
  }

  const senhaProvisoria = generateTemporaryPassword();

  const { data: newUser, error: createError } =
    await adminClient.auth.admin.createUser({
      email,
      password: senhaProvisoria,
      email_confirm: true,
      user_metadata: {
        nome_completo: nomeCompleto,
        cpf: cpfLimpo,
        matricula_ou_turma: matriculaOuTurma || null,
      },
    });

  if (createError || !newUser.user) {
    return {
      success: false,
      error:
        createError?.message.includes("already been registered")
          ? "Este e-mail já está registrado no sistema."
          : `Erro ao criar conta do aluno: ${
              createError?.message ?? "Tente novamente."
            }`,
    };
  }

  await adminClient.from("logs_auditoria").insert({
    ator_id: authCheck.adminId,
    acao: "CADASTRO_ALUNO",
    entidade_afetada: "perfis",
    entidade_id: newUser.user.id,
    detalhes_json: {
      nome_completo: nomeCompleto,
      email,
      cpf: cpfLimpo,
      matricula_ou_turma: matriculaOuTurma || null,
    },
  });

  revalidatePath("/admin/alunos");
  revalidatePath("/admin");

  return {
    success: true,
    data: {
      nomeCompleto,
      email,
      senhaProvisoria,
      tipo: "cadastro",
    },
  };
}

/**
 * 2. Reseta a senha provisória de um aluno em 1 clique (Item 2.1):
 * - Gera nova senha provisória no formato `Med@YYYY#X9z`
 * - Atualiza no Supabase Auth
 * - Marca `precisa_trocar_senha = true` em `public.perfis`
 * - Registra log de auditoria `RESET_SENHA_PROVISORIA`
 */
export async function resetarSenhaProvisoriaAction(
  alunoId: string
): Promise<ActionResult<CredenciaisGeradas>> {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) {
    return { success: false, error: authCheck.error };
  }

  const adminClient = createAdminClient();

  const { data: aluno, error: fetchError } = await adminClient
    .from("perfis")
    .select("id, nome_completo, email, role")
    .eq("id", alunoId)
    .single();

  if (fetchError || !aluno) {
    return { success: false, error: "Aluno não encontrado." };
  }

  const novaSenhaProvisoria = generateTemporaryPassword();

  const { error: authError } = await adminClient.auth.admin.updateUserById(
    aluno.id,
    {
      password: novaSenhaProvisoria,
      email_confirm: true,
    }
  );

  if (authError) {
    return {
      success: false,
      error: `Não foi possível redefinir a senha provisória: ${authError.message}`,
    };
  }

  const { error: updatePerfilError } = await adminClient
    .from("perfis")
    .update({ precisa_trocar_senha: true })
    .eq("id", aluno.id);

  if (updatePerfilError) {
    return {
      success: false,
      error: "A senha foi alterada, mas houve erro ao marcar troca obrigatória.",
    };
  }

  await adminClient.from("logs_auditoria").insert({
    ator_id: authCheck.adminId,
    acao: "RESET_SENHA_PROVISORIA",
    entidade_afetada: "perfis",
    entidade_id: aluno.id,
    detalhes_json: {
      nome_completo: aluno.nome_completo,
      email: aluno.email,
    },
  });

  revalidatePath("/admin/alunos");

  return {
    success: true,
    data: {
      nomeCompleto: aluno.nome_completo,
      email: aluno.email,
      senhaProvisoria: novaSenhaProvisoria,
      tipo: "reset",
    },
  };
}

/**
 * 3. Edita os dados cadastrais básicos de um aluno (Decisão 2A aprovada):
 * - Permite corrigir `nome_completo`, `cpf` e `matricula_ou_turma`
 * - Registra log de auditoria `EDICAO_ALUNO`
 */
export async function editarAlunoAction(input: {
  alunoId: string;
  nomeCompleto: string;
  cpf: string;
  matriculaOuTurma: string;
}): Promise<ActionResult> {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) {
    return { success: false, error: authCheck.error };
  }

  const nomeCompleto = input.nomeCompleto.trim();
  const cpfLimpo = cleanDigits(input.cpf);
  const matriculaOuTurma = input.matriculaOuTurma.trim();

  if (nomeCompleto.length < 3) {
    return {
      success: false,
      error: "O nome completo deve ter pelo menos 3 caracteres.",
    };
  }

  if (!isValidCPF(cpfLimpo)) {
    return {
      success: false,
      error: "CPF inválido. Verifique os 11 dígitos informados.",
    };
  }

  const adminClient = createAdminClient();

  // Verifica se outro usuário já utiliza esse CPF
  const { data: conflitoCpf } = await adminClient
    .from("perfis")
    .select("id")
    .eq("cpf", cpfLimpo)
    .neq("id", input.alunoId)
    .maybeSingle();

  if (conflitoCpf) {
    return {
      success: false,
      error: "Este CPF já está vinculado a outro cadastro.",
    };
  }

  const { data: antes } = await adminClient
    .from("perfis")
    .select("nome_completo, cpf, matricula_ou_turma")
    .eq("id", input.alunoId)
    .single();

  const { error: updateError } = await adminClient
    .from("perfis")
    .update({
      nome_completo: nomeCompleto,
      cpf: cpfLimpo,
      matricula_ou_turma: matriculaOuTurma || null,
    })
    .eq("id", input.alunoId);

  if (updateError) {
    return {
      success: false,
      error: `Erro ao atualizar dados do aluno: ${updateError.message}`,
    };
  }

  await adminClient.from("logs_auditoria").insert({
    ator_id: authCheck.adminId,
    acao: "EDICAO_ALUNO",
    entidade_afetada: "perfis",
    entidade_id: input.alunoId,
    detalhes_json: {
      antes,
      depois: {
        nome_completo: nomeCompleto,
        cpf: cpfLimpo,
        matricula_ou_turma: matriculaOuTurma || null,
      },
    },
  });

  revalidatePath("/admin/alunos");
  revalidatePath("/admin");

  return { success: true };
}

/**
 * 4. Ativa ou desativa um aluno (`ativo = true/false`):
 * - Alunos com histórico nunca são excluídos fisicamente.
 * - Registra log de auditoria `ALTERACAO_STATUS_ALUNO`.
 */
export async function alternarStatusAlunoAction(input: {
  alunoId: string;
  novoStatusAtivo: boolean;
}): Promise<ActionResult> {
  const authCheck = await requireAdmin();
  if (!authCheck.ok) {
    return { success: false, error: authCheck.error };
  }

  const adminClient = createAdminClient();

  const { data: aluno, error: fetchError } = await adminClient
    .from("perfis")
    .select("id, nome_completo, email, ativo")
    .eq("id", input.alunoId)
    .single();

  if (fetchError || !aluno) {
    return { success: false, error: "Aluno não encontrado." };
  }

  const { error: updateError } = await adminClient
    .from("perfis")
    .update({ ativo: input.novoStatusAtivo })
    .eq("id", input.alunoId);

  if (updateError) {
    return {
      success: false,
      error: "Não foi possível alterar o status do aluno.",
    };
  }

  await adminClient.from("logs_auditoria").insert({
    ator_id: authCheck.adminId,
    acao: "ALTERACAO_STATUS_ALUNO",
    entidade_afetada: "perfis",
    entidade_id: input.alunoId,
    detalhes_json: {
      nome_completo: aluno.nome_completo,
      email: aluno.email,
      status_anterior: aluno.ativo,
      status_novo: input.novoStatusAtivo,
    },
  });

  revalidatePath("/admin/alunos");
  revalidatePath("/admin");

  return { success: true };
}
