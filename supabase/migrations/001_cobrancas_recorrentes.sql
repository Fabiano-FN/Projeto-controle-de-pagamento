-- =============================================================================
-- Migração 001 — Cobranças Recorrentes Automáticas (Item 2.4 / Opção 1C)
-- =============================================================================
-- COMO EXECUTAR: Supabase Dashboard -> SQL Editor -> New query -> colar -> Run.
-- Seguro para re-execução (idempotente).
-- =============================================================================

-- 1. Tabela de regras de cobrança automática mensal
create table if not exists public.regras_recorrencia (
  id                  uuid primary key default gen_random_uuid(),
  descricao_base      text not null check (char_length(descricao_base) between 3 and 80),
  valor_original      numeric(10,2) not null check (valor_original > 0),
  dia_vencimento      integer not null check (dia_vencimento between 1 and 28),
  -- NULL = todos os alunos ativos; preenchido = apenas alunos daquela turma exata
  turma_filtro        text,
  mes_inicio          text not null check (mes_inicio ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  -- NULL = cobrança contínua até o Tesoureiro pausar
  mes_fim             text check (mes_fim is null or mes_fim ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  ativa               boolean not null default true,
  ultima_execucao_mes text check (ultima_execucao_mes is null or ultima_execucao_mes ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  criado_por          uuid references public.perfis (id) on delete restrict,
  created_at          timestamptz not null default now(),

  constraint regras_recorrencia_periodo_valido
    check (mes_fim is null or mes_fim >= mes_inicio)
);

comment on table public.regras_recorrencia is 'Regras de geração automática mensal de parcelas executadas via pg_cron ou sob demanda pelo Tesoureiro.';

-- 2. Referência opcional em parcelas para rastrear a origem automática
alter table public.parcelas
  add column if not exists regra_recorrencia_id uuid references public.regras_recorrencia (id) on delete set null;

create index if not exists parcelas_regra_recorrencia_idx
  on public.parcelas (regra_recorrencia_id) where regra_recorrencia_id is not null;

-- 3. RLS em regras_recorrencia (somente Tesoureiro/Admin)
alter table public.regras_recorrencia enable row level security;

drop policy if exists "regras_recorrencia: apenas admin lê" on public.regras_recorrencia;
create policy "regras_recorrencia: apenas admin lê"
  on public.regras_recorrencia for select to authenticated
  using ((select public.is_admin()));

drop policy if exists "regras_recorrencia: apenas admin cria" on public.regras_recorrencia;
create policy "regras_recorrencia: apenas admin cria"
  on public.regras_recorrencia for insert to authenticated
  with check ((select public.is_admin()));

drop policy if exists "regras_recorrencia: apenas admin atualiza" on public.regras_recorrencia;
create policy "regras_recorrencia: apenas admin atualiza"
  on public.regras_recorrencia for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "regras_recorrencia: apenas admin exclui" on public.regras_recorrencia;
create policy "regras_recorrencia: apenas admin exclui"
  on public.regras_recorrencia for delete to authenticated
  using ((select public.is_admin()));

-- 4. Função auxiliar para formatar "YYYY-MM" em "Mês/YYYY" em português
create or replace function public.nome_mes_pt_br(p_mes_referencia text)
returns text
language plpgsql
immutable
as $$
declare
  v_meses text[] := array[
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];
  v_mes integer;
  v_ano text;
begin
  v_ano := split_part(p_mes_referencia, '-', 1);
  v_mes := split_part(p_mes_referencia, '-', 2)::integer;
  if v_mes < 1 or v_mes > 12 then
    return p_mes_referencia;
  end if;
  return v_meses[v_mes] || '/' || v_ano;
end;
$$;

-- 5. Motor idempotente de geração automática mensal (chamado pelo pg_cron ou pelo Tesoureiro)
create or replace function public.processar_regras_recorrencia(
  p_mes_referencia text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mes               text;
  v_regra             public.regras_recorrencia%rowtype;
  v_aluno             record;
  v_descricao_final   text;
  v_data_vencimento   date;
  v_lote_id           uuid;
  v_regras_proc       integer := 0;
  v_criadas_total     integer := 0;
  v_ignoradas_total   integer := 0;
  v_criadas_regra     integer;
begin
  -- Se chamado por um usuário autenticado (botão manual), exige ser admin ativo.
  -- Se chamado pelo pg_cron, auth.uid() é NULL e executa como rotina do sistema.
  if auth.uid() is not null and not public.is_admin() then
    raise exception 'Acesso negado: apenas o Tesoureiro pode executar cobranças recorrentes';
  end if;

  v_mes := coalesce(
    nullif(trim(p_mes_referencia), ''),
    to_char((now() at time zone 'America/Sao_Paulo')::date, 'YYYY-MM')
  );

  if v_mes !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
    raise exception 'Mês de referência inválido: % (use AAAA-MM)', v_mes;
  end if;

  for v_regra in
    select *
      from public.regras_recorrencia
     where ativa = true
       and mes_inicio <= v_mes
       and (mes_fim is null or mes_fim >= v_mes)
     order by created_at asc
  loop
    v_regras_proc := v_regras_proc + 1;
    v_criadas_regra := 0;
    v_lote_id := gen_random_uuid();
    v_descricao_final := trim(v_regra.descricao_base) || ' ' || public.nome_mes_pt_br(v_mes);
    v_data_vencimento := to_date(v_mes || '-' || lpad(v_regra.dia_vencimento::text, 2, '0'), 'YYYY-MM-DD');

    for v_aluno in
      select id
        from public.perfis
       where role = 'aluno'
         and ativo = true
         and (
           v_regra.turma_filtro is null
           or trim(coalesce(matricula_ou_turma, '')) = trim(v_regra.turma_filtro)
         )
    loop
      -- Idempotência (Regra 2A): nunca duplica se já existir cobrança idêntica no mês
      if exists (
        select 1
          from public.parcelas p
         where p.aluno_id = v_aluno.id
           and p.mes_referencia = v_mes
           and lower(trim(p.descricao)) = lower(trim(v_descricao_final))
      ) then
        v_ignoradas_total := v_ignoradas_total + 1;
        continue;
      end if;

      -- Dispara automaticamente o trigger parcelas_aplicar_saldo se saldo_credito > 0
      insert into public.parcelas (
        aluno_id,
        descricao,
        mes_referencia,
        valor_original,
        data_vencimento,
        lote_id,
        criado_por,
        regra_recorrencia_id
      ) values (
        v_aluno.id,
        v_descricao_final,
        v_mes,
        v_regra.valor_original,
        v_data_vencimento,
        v_lote_id,
        coalesce(auth.uid(), v_regra.criado_por),
        v_regra.id
      );

      v_criadas_regra := v_criadas_regra + 1;
      v_criadas_total := v_criadas_total + 1;
    end loop;

    update public.regras_recorrencia
       set ultima_execucao_mes = v_mes
     where id = v_regra.id;

    if v_criadas_regra > 0 then
      insert into public.logs_auditoria (ator_id, acao, entidade_afetada, entidade_id, detalhes_json)
      values (
        auth.uid(),
        'EXECUCAO_RECORRENCIA',
        'regras_recorrencia',
        v_regra.id,
        jsonb_build_object(
          'mes_referencia', v_mes,
          'descricao_gerada', v_descricao_final,
          'parcelas_criadas', v_criadas_regra,
          'lote_id', v_lote_id,
          'origem', case when auth.uid() is null then 'pg_cron' else 'manual_admin' end
        )
      );
    end if;
  end loop;

  return jsonb_build_object(
    'mes_referencia', v_mes,
    'regras_processadas', v_regras_proc,
    'parcelas_criadas', v_criadas_total,
    'ignoradas_duplicadas', v_ignoradas_total
  );
end;
$$;

revoke execute on function public.processar_regras_recorrencia(text) from public, anon;
grant execute on function public.processar_regras_recorrencia(text) to authenticated;

-- 6. Agendamento automático via pg_cron (todo dia 1º às 08h00 de Brasília = 11:00 UTC)
create extension if not exists pg_cron with schema extensions;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'processar-regras-recorrencia-mensal') then
    perform cron.unschedule('processar-regras-recorrencia-mensal');
  end if;

  perform cron.schedule(
    'processar-regras-recorrencia-mensal',
    '0 11 1 * *',
    $job$select public.processar_regras_recorrencia();$job$
  );
end;
$$;
