-- Supabase > SQL Editor. Es repetible: sirve para instalar y para actualizar.
-- (Si tu tabla alumnados es anterior a la columna "clave", ejecuta antes migracion.sql)

create table if not exists public.alumnados (
  id bigint generated always as identity primary key,
  numero integer,
  nombre text not null,
  total_listening numeric,
  toeic_listening numeric,
  total_reading numeric,
  toeic_reading numeric,
  total_toeic numeric,
  nivel_cefr text generated always as (
    case
      when total_toeic is null then null
      when total_toeic < 120 then 'Pre-A1'
      when total_toeic < 225 then 'A1'
      when total_toeic < 550 then 'A2'
      when total_toeic < 785 then 'B1'
      when total_toeic < 945 then 'B2'
      else 'C1'
    end) stored,
  teacher text not null default '',
  grupo text not null default '',
  carrera text not null default '',
  modalidad text not null default '',
  periodo text not null default '',
  corregido boolean not null default false,
  created_at timestamptz not null default now(),
  clave text not null unique
);

-- ESTADO: todo alumno nuevo nace "activo"; "baja" lo oculta sin borrar el registro
alter table public.alumnados add column if not exists estado text not null default 'activo';
alter table public.alumnados add column if not exists fecha_baja timestamptz;

-- Validaciones en la base (aunque alguien se salte la interfaz)
alter table public.alumnados drop constraint if exists alumnados_estado_chk;
alter table public.alumnados add constraint alumnados_estado_chk check (estado in ('activo','baja'));
alter table public.alumnados drop constraint if exists alumnados_rangos_chk;
alter table public.alumnados add constraint alumnados_rangos_chk check (
  char_length(nombre) between 1 and 120
  and (total_listening is null or total_listening between 0 and 100)
  and (total_reading   is null or total_reading   between 0 and 100)
  and (toeic_listening is null or toeic_listening between 0 and 495)
  and (toeic_reading   is null or toeic_reading   between 0 and 495)
  and (total_toeic     is null or total_toeic     between 0 and 990)) not valid;

create table if not exists public.historial_cambios (
  id bigint generated always as identity primary key,
  usuario_id uuid, accion text, detalle jsonb, created_at timestamptz default now()
);
alter table public.historial_cambios add column if not exists detalle jsonb;
alter table public.historial_cambios add column if not exists created_at timestamptz default now();

-- ACCESO: solo cuentas con rol "coordinacion" (no basta con estar logueado)
create or replace function public.es_coordinacion() returns boolean
language sql stable as $$ select coalesce(auth.jwt() -> 'app_metadata' ->> 'rol', '') = 'coordinacion' $$;

alter table public.alumnados enable row level security;
alter table public.historial_cambios enable row level security;
alter table if exists public.usuarios enable row level security;
-- Cada cuenta puede leer únicamente su propia fila (la página la necesita para iniciar sesión)
do $$ begin
  if to_regclass('public.usuarios') is not null then
    drop policy if exists usuarios_propio on public.usuarios;
    create policy usuarios_propio on public.usuarios for select to authenticated using (id = auth.uid());
  end if;
end $$;

drop policy if exists alumnados_auth on public.alumnados;
drop policy if exists alumnados_sel on public.alumnados;
drop policy if exists alumnados_ins on public.alumnados;
drop policy if exists alumnados_upd on public.alumnados;
create policy alumnados_sel on public.alumnados for select to authenticated using (public.es_coordinacion());
create policy alumnados_ins on public.alumnados for insert to authenticated with check (public.es_coordinacion());
create policy alumnados_upd on public.alumnados for update to authenticated using (public.es_coordinacion()) with check (public.es_coordinacion());
-- Sin política de DELETE: nadie puede borrar registros desde la API (solo "dar de baja").

drop policy if exists historial_auth on public.historial_cambios;
drop policy if exists historial_sel on public.historial_cambios;
drop policy if exists historial_ins on public.historial_cambios;
create policy historial_sel on public.historial_cambios for select to authenticated using (public.es_coordinacion());
create policy historial_ins on public.historial_cambios for insert to authenticated
  with check (public.es_coordinacion() and usuario_id = auth.uid());
-- Sin UPDATE/DELETE: el historial no se puede alterar.

revoke all on public.alumnados, public.historial_cambios from anon;

-- DAR ACCESO a una cuenta (cambia el correo y ejecuta; luego esa persona debe cerrar sesión y volver a entrar):
-- update auth.users set raw_app_meta_data = coalesce(raw_app_meta_data,'{}'::jsonb) || '{"rol":"coordinacion"}'::jsonb
--   where email = 'TU_CORREO@utna.edu.mx';
