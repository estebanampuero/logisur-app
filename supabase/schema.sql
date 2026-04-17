-- ============================================================
-- LogiSur — Schema de base de datos
-- Ejecutar en: Supabase Dashboard > SQL Editor > New Query
-- ============================================================

-- Tabla: perfiles (extiende auth.users)
create table if not exists public.perfiles (
  id        uuid references auth.users(id) on delete cascade primary key,
  nombre    text not null default '',
  telefono  text,
  created_at timestamptz default now() not null
);

-- Tabla: publicaciones (cargas y rutas)
create table if not exists public.publicaciones (
  id                uuid        default gen_random_uuid() primary key,
  usuario_id        uuid        references auth.users(id) on delete cascade not null,
  tipo              text        not null check (tipo in ('carga', 'ruta')),
  origen            text        not null,
  destino           text        not null,
  origen_lat        double precision,
  origen_lng        double precision,
  destino_lat       double precision,
  destino_lng       double precision,
  fecha             date        not null,
  descripcion       text,
  telefono_contacto text,
  estado            text        not null default 'activa' check (estado in ('activa', 'cerrada')),
  tipo_transporte   text,
  capacidad_kg      integer,
  extras            text[]      not null default '{}',
  created_at        timestamptz default now() not null
);

-- ============================================================
-- Row Level Security
-- ============================================================
alter table public.perfiles       enable row level security;
alter table public.publicaciones  enable row level security;

-- Perfiles: lectura pública, modificación solo del dueño
drop policy if exists "perfiles_select_all"  on public.perfiles;
drop policy if exists "perfiles_insert_own"  on public.perfiles;
drop policy if exists "perfiles_update_own"  on public.perfiles;
create policy "perfiles_select_all"   on public.perfiles for select using (true);
create policy "perfiles_insert_own"   on public.perfiles for insert with check (auth.uid() = id);
create policy "perfiles_update_own"   on public.perfiles for update using (auth.uid() = id);

-- Publicaciones: lectura pública (activas), escritura solo del dueño
drop policy if exists "publicaciones_select_activas"  on public.publicaciones;
drop policy if exists "publicaciones_insert_auth"     on public.publicaciones;
drop policy if exists "publicaciones_update_own"      on public.publicaciones;
drop policy if exists "publicaciones_delete_own"      on public.publicaciones;
create policy "publicaciones_select_activas"  on public.publicaciones for select using (estado = 'activa');
create policy "publicaciones_insert_auth"     on public.publicaciones for insert with check (auth.uid() = usuario_id);
create policy "publicaciones_update_own"      on public.publicaciones for update using (auth.uid() = usuario_id);
create policy "publicaciones_delete_own"      on public.publicaciones for delete using (auth.uid() = usuario_id);

-- ============================================================
-- Trigger: crear perfil automáticamente al registrar usuario
-- ============================================================
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.perfiles (id, nombre, telefono)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'nombre', ''),
    new.raw_user_meta_data->>'telefono'
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ============================================================
-- Realtime: habilitar para publicaciones (idempotente)
-- ============================================================
do $$ begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'publicaciones'
  ) then
    alter publication supabase_realtime add table public.publicaciones;
  end if;
end $$;

-- ============================================================
-- MIGRACIÓN: FK directa publicaciones → perfiles
-- Necesaria para que PostgREST pueda hacer el join
--   select('*, perfiles(nombre)')
-- Sin esta FK se obtiene un 400 Bad Request.
--
-- Ejecutar en: Supabase Dashboard > SQL Editor > New Query
-- ============================================================

-- Reemplaza la FK a auth.users por una FK a public.perfiles
-- (perfiles.id == auth.users.id, son el mismo UUID)
alter table public.publicaciones
  drop constraint if exists publicaciones_usuario_id_fkey;

alter table public.publicaciones
  add constraint publicaciones_usuario_id_fkey
  foreign key (usuario_id) references public.perfiles(id) on delete cascade;
