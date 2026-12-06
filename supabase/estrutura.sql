-- =====================================================================
-- MINHA ESTANTE — estrutura do banco no Supabase (PostgreSQL)
-- Como usar: Painel do Supabase → SQL Editor → New query → cole tudo → Run
-- =====================================================================

-- 1. A tabela: uma linha por item da estante.
--    "dados" guarda o item inteiro em JSON (jsonb). Assim, quando o site
--    ganhar campos novos, não precisamos mudar a tabela.
create table if not exists public.itens (
  user_id        uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id             text        not null,
  dados          jsonb       not null,
  atualizado_em  timestamptz not null default now(),
  primary key (user_id, id)          -- o mesmo id pode existir em contas diferentes
);

-- 2. Segurança (RLS = Row Level Security): liga as regras por linha.
--    Sem uma regra que permita, ninguém lê nem escreve nada.
alter table public.itens enable row level security;

-- 3. As regras: cada pessoa só enxerga e mexe nas PRÓPRIAS linhas.
--    auth.uid() = o id de quem está logado no site.
drop policy if exists "ver os meus itens"    on public.itens;
drop policy if exists "criar os meus itens"  on public.itens;
drop policy if exists "mudar os meus itens"  on public.itens;
drop policy if exists "apagar os meus itens" on public.itens;

create policy "ver os meus itens"    on public.itens for select to authenticated using (auth.uid() = user_id);
create policy "criar os meus itens"  on public.itens for insert to authenticated with check (auth.uid() = user_id);
create policy "mudar os meus itens"  on public.itens for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "apagar os meus itens" on public.itens for delete to authenticated using (auth.uid() = user_id);

-- 4. Permissão para usuários logados usarem a tabela (as regras acima continuam valendo).
grant select, insert, update, delete on public.itens to authenticated;

-- 5. Atualiza "atualizado_em" sozinho a cada mudança.
create or replace function public.marcar_atualizacao() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.atualizado_em := now();
  return new;
end $$;

drop trigger if exists itens_atualizado on public.itens;
create trigger itens_atualizado before update on public.itens
  for each row execute function public.marcar_atualizacao();

-- Pronto! Para conferir: Table Editor → itens (vai estar vazia até você entrar no site).
