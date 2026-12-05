-- RPG TABLE, Etapa 1: perfis de usuário.
-- Execute no Supabase: SQL Editor > New query > cole tudo > Run.
-- Pode ser executado de novo sem estragar nada (é idempotente).

-- 1) Tabela de perfis: uma linha por usuário (inclusive convidados).
create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 30),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- 2) Segurança: RLS ligado. Cada usuário só enxerga e edita o PRÓPRIO perfil.
--    (Na Etapa 2, participantes de uma mesma sala também poderão ver os nomes uns dos outros.)
alter table public.profiles enable row level security;

drop policy if exists "perfil: ler o próprio" on public.profiles;
create policy "perfil: ler o próprio"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()));

drop policy if exists "perfil: editar o próprio" on public.profiles;
create policy "perfil: editar o próprio"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Sem políticas de insert/delete: o perfil é criado pelo gatilho abaixo
-- e apagado em cascata quando o usuário é removido.

-- 3) Permissões de coluna: o usuário só pode alterar o nome.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;

-- 4) Mantém updated_at correto.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch
  before update on public.profiles
  for each row execute function public.touch_updated_at();

-- 5) Cria o perfil automaticamente quando alguém se cadastra, entra com Google
--    ou entra como convidado. O nome vem do cadastro, do Google ou do e-mail.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  nome text;
begin
  nome := nullif(btrim(coalesce(
    new.raw_user_meta_data ->> 'display_name',
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    split_part(coalesce(new.email, ''), '@', 1)
  )), '');
  nome := left(coalesce(nome, 'Convidado'), 30);

  insert into public.profiles (id, display_name)
  values (new.id, nome)
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 6) Cria perfis para usuários que já existiam antes deste script.
insert into public.profiles (id, display_name)
select u.id,
       left(coalesce(nullif(btrim(coalesce(
         u.raw_user_meta_data ->> 'display_name',
         u.raw_user_meta_data ->> 'full_name',
         u.raw_user_meta_data ->> 'name',
         split_part(coalesce(u.email, ''), '@', 1)
       )), ''), 'Convidado'), 30)
from auth.users u
on conflict (id) do nothing;

-- 7) Limpeza opcional de convidados antigos (o Supabase não apaga sozinho).
--    Rode de vez em quando, se quiser:
-- delete from auth.users where is_anonymous is true and created_at < now() - interval '30 days';
