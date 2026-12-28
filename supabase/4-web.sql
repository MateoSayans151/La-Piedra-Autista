-- La Piedra Autista, versión 3.2: para entrar al grupo hace falta el enlace de invitación.
-- Correr DESPUÉS de 3-novedades.sql, en Supabase → SQL Editor → Run. Se puede repetir sin perder datos: no cambia el enlace.
-- A quienes ya están en el grupo no les cambia nada. Los códigos de D&D y los de cambio de celular siguen igual.

-- Control: con 6-mundos.sql ya instalado, este archivo volvería atrás funciones que ahora separan los mundos.
do $$ begin
  if to_regclass('public.krabor_mundos') is not null then
    raise exception 'No hace falta correr este archivo: la base ya está en una versión más nueva (6-mundos.sql). No se cambió nada.';
  end if;
end $$;

create table if not exists public.piedra_invitaciones (   -- una sola fila: la invitación del grupo
  id int primary key default 1 check (id = 1),
  codigo text not null,                -- 32 letras y números al azar: no se puede adivinar probando
  creado timestamptz not null default now()
);
alter table public.piedra_invitaciones enable row level security;
revoke all on public.piedra_invitaciones from anon, authenticated;

/* gen_random_uuid usa azar criptográfico: 122 bits */
create or replace function public.piedra_al_sortear_invitacion() returns text
language sql volatile set search_path = pg_catalog as $$ select replace(gen_random_uuid()::text, '-', '') $$;

insert into public.piedra_invitaciones (id, codigo) values (1, public.piedra_al_sortear_invitacion()) on conflict (id) do nothing;

-- ---------- Entrar ----------

/* Registro: el nombre y la invitación del grupo. La primera persona no la necesita, porque todavía no hay quién la invite. */
create or replace function public.piedra_registrar(p_nombre text, p_apellido text, p_invitacion text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v uuid; v_nombre text; v_codigo text := lower(trim(coalesce(p_invitacion, '')));
begin
  if auth.uid() is null then raise exception 'Falta iniciar sesión.'; end if;
  if exists (select 1 from piedra_sesiones where uid = auth.uid()) then return piedra_perfil(); end if;
  -- De a un registro por vez, y nunca en el medio de una renovación del enlace
  perform 1 from piedra_invitaciones where id = 1 for update;
  if exists (select 1 from piedra_integrantes) then
    if v_codigo = '' then raise exception 'Pedile el enlace de invitación a alguien del grupo.' using hint = 'sin_invitacion'; end if;
    if not exists (select 1 from piedra_invitaciones where id = 1 and codigo = v_codigo) then
      raise exception 'Esa invitación no existe o ya venció. Pedile el enlace nuevo a alguien del grupo.' using hint = 'sin_invitacion';
    end if;
  end if;
  v_nombre := left(trim(regexp_replace(piedra_necesita(p_nombre, 'tu nombre') || ' ' || coalesce(p_apellido, ''), '\s+', ' ', 'g')), 60);
  if exists (select 1 from piedra_integrantes where krabor_norm(nombre) = krabor_norm(v_nombre)) then
    raise exception 'Ya hay alguien que se llama % en el grupo. Agregá tu apellido o, si sos vos con otro celular, pedí un código.', v_nombre;
  end if;
  if (select count(*) from piedra_integrantes) >= 60 then raise exception 'El grupo está lleno.'; end if;
  insert into piedra_integrantes (nombre) values (v_nombre) returning id into v;
  insert into piedra_sesiones (uid, integrante) values (auth.uid(), v);
  return piedra_perfil();
end $$;

/* La que usan las versiones 3.1 y anteriores: sin invitación ya no se entra. Es igual a la del archivo 2. */
create or replace function public.piedra_registrar(p_nombre text, p_apellido text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'Falta iniciar sesión.'; end if;
  if exists (select 1 from piedra_sesiones where uid = auth.uid()) then return piedra_perfil(); end if;
  return piedra_registrar(p_nombre, p_apellido, null);
end $$;

-- ---------- Administrar la invitación ----------

create or replace function public.piedra_invitacion() returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform piedra_yo_admin();
  return (select codigo from piedra_invitaciones where id = 1);
end $$;

/* Cambia el enlace: el anterior deja de servir en el momento */
create or replace function public.piedra_invitacion_renovar() returns text
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v text;
begin
  perform piedra_yo_admin();
  update piedra_invitaciones set codigo = piedra_al_sortear_invitacion(), creado = now() where id = 1 returning codigo into v;
  return v;
end $$;

-- ---------- Permisos ----------

revoke execute on function public.piedra_al_sortear_invitacion(), public.piedra_registrar(text, text, text), public.piedra_registrar(text, text),
  public.piedra_invitacion(), public.piedra_invitacion_renovar() from public, anon, authenticated;
grant execute on function public.piedra_registrar(text, text, text), public.piedra_registrar(text, text),
  public.piedra_invitacion(), public.piedra_invitacion_renovar() to authenticated;
notify pgrst, 'reload schema';
select 'La invitación está lista: se comparte desde la app, en Grupo' as resultado;
