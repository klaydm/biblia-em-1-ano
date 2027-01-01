-- Sincronização do progresso por "código pessoal".
-- O navegador só envia o hash (SHA-256) do código; o código em si nunca sai do aparelho.
-- A tabela fica fechada (RLS sem políticas): só as 2 funções abaixo podem ler/gravar.

create table if not exists public.biblia_progresso (
  code_hash  text primary key check (char_length(code_hash) = 64),
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.biblia_progresso enable row level security;

create or replace function public.biblia_get(p_hash text)
returns jsonb language sql security definer set search_path = public as $$
  select data from public.biblia_progresso where code_hash = p_hash;
$$;

create or replace function public.biblia_save(p_hash text, p_data jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_hash !~ '^[0-9a-f]{64}$' or pg_column_size(p_data) > 20000 then
    raise exception 'dados inválidos';
  end if;
  insert into public.biblia_progresso(code_hash, data, updated_at)
  values (p_hash, p_data, now())
  on conflict (code_hash) do update set data = excluded.data, updated_at = now();
end $$;

revoke all on function public.biblia_get(text), public.biblia_save(text, jsonb) from public;
grant execute on function public.biblia_get(text), public.biblia_save(text, jsonb) to anon, authenticated;
