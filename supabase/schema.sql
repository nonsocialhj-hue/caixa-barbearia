-- Caixa da barbearia: banco de dados no Supabase
-- Rode este arquivo inteiro em: Supabase › SQL Editor › New query › Run. Pode rodar de novo sem perder dados.
-- Cada login só lê e grava as próprias barbearias (Row Level Security).

create table if not exists public.barbearias (
  id            text primary key check (length(id) between 6 and 64),
  dono          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  dados         jsonb not null default '{}'::jsonb check (jsonb_typeof(dados) = 'object' and length(dados::text) < 200000),
  atualizado_em timestamptz not null default clock_timestamp()
);
create index if not exists barbearias_dono on public.barbearias (dono);

-- Uma linha por dia de caixa, com os lançamentos e o fechamento
create table if not exists public.dias (
  barbearia_id  text not null references public.barbearias(id) on delete cascade,
  data          date not null,
  dados         jsonb not null default '{}'::jsonb check (jsonb_typeof(dados) = 'object' and length(dados::text) < 500000),
  atualizado_em timestamptz not null default clock_timestamp(),
  primary key (barbearia_id, data)
);

-- Quem não entrou na conta (anon) não tem acesso nenhum.
revoke all on public.barbearias, public.dias from anon, authenticated;
grant select, insert, update, delete on public.barbearias, public.dias to authenticated;

alter table public.barbearias enable row level security;
alter table public.dias       enable row level security;

drop policy if exists "cada login acessa as proprias barbearias" on public.barbearias;
create policy "cada login acessa as proprias barbearias" on public.barbearias
  for all to authenticated
  using ((select auth.uid()) = dono)
  with check ((select auth.uid()) = dono);

drop policy if exists "cada login acessa os dias das proprias barbearias" on public.dias;
create policy "cada login acessa os dias das proprias barbearias" on public.dias
  for all to authenticated
  using (barbearia_id in (select id from public.barbearias where dono = (select auth.uid())))
  with check (barbearia_id in (select id from public.barbearias where dono = (select auth.uid())));

-- Junta só o que mudou. Assim, dois aparelhos lançando ao mesmo tempo não apagam um ao outro.
create or replace function public.caixa_juntar(a jsonb, b jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(a) is distinct from 'object' or jsonb_typeof(b) is distinct from 'object' then return b; end if;
  return coalesce((
    select jsonb_object_agg(k, case when not b ? k then a -> k when not a ? k then b -> k else public.caixa_juntar(a -> k, b -> k) end)
    from (select jsonb_object_keys(a) as k union select jsonb_object_keys(b)) as chaves), '{}'::jsonb);
end $$;

-- As duas funções abaixo rodam com as permissões de quem chamou, então as regras acima continuam valendo.
create or replace function public.salvar_barbearia(p_id text, p_dados jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare r public.barbearias;
begin
  insert into public.barbearias as t (id, dados) values (p_id, p_dados)
  on conflict (id) do update set dados = public.caixa_juntar(t.dados, excluded.dados), atualizado_em = clock_timestamp()
  returning * into r;
  return jsonb_build_object('dados', r.dados, 'em', r.atualizado_em);
end $$;

create or replace function public.salvar_dia(p_barbearia text, p_data date, p_dados jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare r public.dias;
begin
  insert into public.dias as t (barbearia_id, data, dados) values (p_barbearia, p_data, p_dados)
  on conflict (barbearia_id, data) do update set dados = public.caixa_juntar(t.dados, excluded.dados), atualizado_em = clock_timestamp()
  returning * into r;
  return jsonb_build_object('dados', r.dados, 'em', r.atualizado_em);
end $$;

revoke execute on function public.caixa_juntar(jsonb, jsonb), public.salvar_barbearia(text, jsonb), public.salvar_dia(text, date, jsonb) from public, anon;
grant  execute on function public.caixa_juntar(jsonb, jsonb), public.salvar_barbearia(text, jsonb), public.salvar_dia(text, date, jsonb) to authenticated;

-- Tempo real: o celular vê na hora o que foi lançado no computador
do $$
begin
  begin alter publication supabase_realtime add table public.barbearias; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.dias;       exception when duplicate_object then null; end;
end $$;
