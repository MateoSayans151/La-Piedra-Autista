-- La Piedra Autista: grupo, casas, juegos y juntadas.
-- Correr DESPUÉS de 1-base-de-datos.sql, en Supabase → SQL Editor → Run. Se puede repetir sin perder datos.
-- Igual que en el archivo 1: las tablas están cerradas y la app solo usa las funciones de abajo.

-- Control: con 6-mundos.sql ya instalado, este archivo volvería atrás funciones que ahora separan los mundos.
do $$ begin
  if to_regclass('public.krabor_mundos') is not null then
    raise exception 'No hace falta correr este archivo: la base ya está en una versión más nueva (6-mundos.sql). No se cambió nada.';
  end if;
end $$;

create table if not exists public.piedra_integrantes (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  sobre text not null default '',
  admin boolean not null default false,
  codigo text unique,                  -- invitación, sirve una sola vez
  miembro text unique references public.krabor_miembros(id) on delete set null,   -- su usuario de D&D, si juega
  creado timestamptz not null default now()
);
create table if not exists public.piedra_sesiones (
  uid uuid primary key,
  integrante uuid not null references public.piedra_integrantes(id) on delete cascade
);
drop function if exists public.piedra_dispositivo(text);      -- eran para Firebase, ya no se usan
drop function if exists public.piedra_aviso(text, uuid);
drop table if exists public.piedra_dispositivos;
create table if not exists public.piedra_avisos (   -- la app los revisa cada tanto y muestra la notificación
  id bigint generated always as identity primary key,
  para uuid not null references public.piedra_integrantes(id) on delete cascade,
  titulo text not null,
  texto text not null default '',
  fecha timestamptz,
  donde text not null,                 -- grupo | dnd
  ref uuid not null,                   -- la juntada o la reunión
  creado timestamptz not null default now()
);
create index if not exists piedra_avisos_para on public.piedra_avisos (para, id);
create table if not exists public.piedra_casas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  direccion text not null default '',
  notas text not null default '',
  creador uuid references public.piedra_integrantes(id) on delete set null
);
create table if not exists public.piedra_juegos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  minimo int, maximo int, minutos int,
  notas text not null default '',
  duenio uuid not null references public.piedra_integrantes(id) on delete cascade
);
create table if not exists public.piedra_juntadas (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  fecha timestamptz not null,
  casa uuid references public.piedra_casas(id) on delete set null,
  lugar text not null default '',      -- si no es en una casa de la lista
  notas text not null default '',
  cancelada boolean not null default false,
  creador uuid references public.piedra_integrantes(id) on delete set null
);
create table if not exists public.piedra_asistencias (
  juntada uuid not null references public.piedra_juntadas(id) on delete cascade,
  integrante uuid not null references public.piedra_integrantes(id) on delete cascade,
  respuesta text not null check (respuesta in ('si', 'no', 'quizas')),
  primary key (juntada, integrante)
);
create table if not exists public.piedra_cosas (   -- lo que se juega, se toma y se come en una juntada
  id uuid primary key default gen_random_uuid(),
  juntada uuid not null references public.piedra_juntadas(id) on delete cascade,
  tipo text not null check (tipo in ('juego', 'bebida', 'comida', 'otro')),
  texto text not null,
  juego uuid references public.piedra_juegos(id) on delete set null,
  propuso uuid references public.piedra_integrantes(id) on delete set null,
  lleva uuid references public.piedra_integrantes(id) on delete set null,
  creado timestamptz not null default now(),
  unique (juntada, juego)
);

do $$ declare t text; begin
  foreach t in array array['integrantes','sesiones','avisos','casas','juegos','juntadas','asistencias','cosas'] loop
    execute format('alter table public.piedra_%s enable row level security', t);
    execute format('revoke all on public.piedra_%s from anon, authenticated', t);
  end loop;
end $$;

-- ---------- Quién pregunta ----------

create or replace function public.piedra_yo() returns public.piedra_integrantes
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare i piedra_integrantes;
begin
  select x.* into i from piedra_integrantes x join piedra_sesiones s on s.integrante = x.id where s.uid = auth.uid();
  if i.id is null then raise exception 'Este celular no está unido al grupo.' using errcode = 'P0001', hint = 'sin_grupo'; end if;
  return i;
end $$;

create or replace function public.piedra_yo_admin() returns public.piedra_integrantes
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare i piedra_integrantes := piedra_yo();
begin
  if not i.admin then raise exception 'Solo quien administra el grupo puede hacer eso.'; end if;
  return i;
end $$;

/* Falla si quien pregunta no es p_duenio ni administra el grupo */
create or replace function public.piedra_permiso(p_duenio uuid) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare i piedra_integrantes := piedra_yo();
begin
  if not i.admin and p_duenio is distinct from i.id then raise exception 'Solo puede cambiarlo quien lo cargó.'; end if;
end $$;

create or replace function public.piedra_necesita(p_texto text, p_que text) returns text
language plpgsql immutable set search_path = pg_catalog as $$
begin
  if trim(coalesce(p_texto, '')) = '' then raise exception 'Falta completar: %.', p_que; end if;
  return left(trim(p_texto), 200);
end $$;

-- ---------- Entrar ----------

/* Devuelve quién soy. Quien ya estaba en la app de Krabor pasa al grupo solo. */
create or replace function public.piedra_perfil() returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare i piedra_integrantes; m krabor_miembros;
begin
  select x.* into m from krabor_miembros x join krabor_sesiones s on s.miembro = x.id where s.uid = auth.uid();
  if m.id is not null and not exists (select 1 from piedra_sesiones where uid = auth.uid()) then
    insert into piedra_integrantes (nombre, admin, miembro) values (m.nombre, m.es_dm, m.id) on conflict (miembro) do nothing;
    insert into piedra_sesiones (uid, integrante) select auth.uid(), id from piedra_integrantes where miembro = m.id;
  end if;
  i := piedra_yo();
  return jsonb_build_object('id', i.id, 'nombre', i.nombre, 'sobre', i.sobre, 'admin', i.admin,
    'dnd', case when m.id is not null then krabor_perfil() end);
end $$;

/* Registro sin invitación: es de las versiones 3.1 y anteriores y ya no deja entrar. El registro de verdad está en 4-web.sql. */
create or replace function public.piedra_registrar(p_nombre text, p_apellido text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'Falta iniciar sesión.'; end if;
  if exists (select 1 from piedra_sesiones where uid = auth.uid()) then return piedra_perfil(); end if;
  return piedra_registrar(p_nombre, p_apellido, null);
end $$;

/* Entrar a D&D con el código que da el DM. El código del DM además da la administración del grupo. */
create or replace function public.piedra_dnd_entrar(p_codigo text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo(); m krabor_miembros;
begin
  update krabor_miembros set codigo = null
    where codigo = upper(regexp_replace(coalesce(p_codigo, ''), '[^0-9A-Za-z]', '', 'g')) returning * into m;
  if m.id is null then raise exception 'Ese código no existe o ya se usó. Pedile otro al DM.'; end if;
  delete from krabor_sesiones where miembro = m.id or uid in (select uid from piedra_sesiones where integrante = yo.id);
  update piedra_integrantes set miembro = null where miembro = m.id and id <> yo.id;
  update piedra_integrantes set miembro = m.id, admin = admin or m.es_dm where id = yo.id;
  insert into krabor_sesiones (uid, miembro) select uid, m.id from piedra_sesiones where integrante = yo.id;
  return piedra_perfil();
end $$;

create or replace function public.piedra_unirse(p_codigo text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare i piedra_integrantes;
begin
  if auth.uid() is null then raise exception 'Falta iniciar sesión.'; end if;
  update piedra_integrantes set codigo = null
    where codigo = upper(regexp_replace(coalesce(p_codigo, ''), '[^0-9A-Za-z]', '', 'g')) returning * into i;
  if i.id is null then perform krabor_unirse(p_codigo);   -- invitación copiada desde Foundry
  else
    insert into piedra_sesiones (uid, integrante) values (auth.uid(), i.id) on conflict (uid) do update set integrante = excluded.integrante;
    delete from krabor_sesiones where uid = auth.uid();
    if i.miembro is not null then insert into krabor_sesiones (uid, miembro) values (auth.uid(), i.miembro); end if;
  end if;
  return piedra_perfil();
end $$;

create or replace function public.piedra_salir() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from krabor_sesiones where uid = auth.uid();
  delete from piedra_sesiones where uid = auth.uid();
end $$;

-- ---------- Integrantes ----------

create or replace function public.piedra_grupo_lista() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'nombre', i.nombre, 'sobre', i.sobre, 'admin', i.admin, 'yo', i.id = yo.id,
      'unido', exists (select 1 from piedra_sesiones s where s.integrante = i.id), 'miembro', i.miembro,
      'juegos', (select coalesce(jsonb_agg(j.nombre order by j.nombre), '[]') from piedra_juegos j where j.duenio = i.id))
    order by lower(i.nombre)), '[]') from piedra_integrantes i);
end $$;

create or replace function public.piedra_integrante_guardar(p_id uuid, p_nombre text, p_sobre text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v uuid; v_nombre text := piedra_necesita(p_nombre, 'el nombre');
begin
  if p_id is null then
    perform piedra_yo_admin();
    insert into piedra_integrantes (nombre, sobre) values (v_nombre, left(coalesce(p_sobre, ''), 500)) returning id into v;
  else
    perform piedra_permiso(p_id);
    update piedra_integrantes set nombre = v_nombre, sobre = left(coalesce(p_sobre, ''), 500) where id = p_id returning id into v;
  end if;
  return v;
end $$;

create or replace function public.piedra_integrante_invitar(p_id uuid) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare v text := krabor_codigo();
begin
  perform piedra_yo_admin();
  update piedra_integrantes set codigo = v where id = p_id;
  if not found then raise exception 'Esa persona ya no está en el grupo.'; end if;
  return v;
end $$;

create or replace function public.piedra_integrante_quitar(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo_admin();
begin
  if p_id = yo.id then raise exception 'No podés sacarte a vos.'; end if;
  delete from krabor_sesiones where uid in (select uid from piedra_sesiones where integrante = p_id);
  delete from piedra_integrantes where id = p_id;
end $$;

/* Da o quita el acceso a D&D. Solo el DM, porque así se ven las fichas y la wiki de ese usuario. */
create or replace function public.piedra_vincular(p_id uuid, p_miembro text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare dm krabor_miembros := krabor_yo_dm();
begin
  if p_id = (piedra_yo()).id then raise exception 'Tu propio acceso de DM no se puede cambiar.'; end if;
  if p_miembro is not null and p_miembro = dm.id then raise exception 'Ese usuario es el tuyo.'; end if;
  delete from krabor_sesiones where uid in (select s.uid from piedra_sesiones s join piedra_integrantes i on i.id = s.integrante where i.id = p_id or i.miembro = p_miembro);
  if p_miembro is not null then update piedra_integrantes set miembro = null where miembro = p_miembro; end if;
  update piedra_integrantes set miembro = p_miembro where id = p_id;
  if p_miembro is not null then
    insert into krabor_sesiones (uid, miembro) select uid, p_miembro from piedra_sesiones where integrante = p_id;
  end if;
end $$;

-- ---------- Casas y juegos ----------

create or replace function public.piedra_casas_lista() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre, 'direccion', direccion, 'notas', notas,
    'editable', yo.admin or creador is not distinct from yo.id) order by lower(nombre)), '[]') from piedra_casas);
end $$;

create or replace function public.piedra_casa_guardar(p_id uuid, p_nombre text, p_direccion text, p_notas text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo(); v uuid; v_nombre text := piedra_necesita(p_nombre, 'el nombre de la casa');
begin
  if p_id is null then
    insert into piedra_casas (nombre, direccion, notas, creador) values (v_nombre, left(coalesce(p_direccion, ''), 300), left(coalesce(p_notas, ''), 500), yo.id) returning id into v;
  else
    perform piedra_permiso((select creador from piedra_casas where id = p_id));
    update piedra_casas set nombre = v_nombre, direccion = left(coalesce(p_direccion, ''), 300), notas = left(coalesce(p_notas, ''), 500) where id = p_id returning id into v;
  end if;
  return v;
end $$;

create or replace function public.piedra_casa_borrar(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform piedra_permiso((select creador from piedra_casas where id = p_id));
  update piedra_juntadas j set lugar = c.nombre from piedra_casas c where c.id = p_id and j.casa = c.id;
  delete from piedra_casas where id = p_id;
end $$;

create or replace function public.piedra_juegos_lista() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'nombre', j.nombre, 'minimo', j.minimo, 'maximo', j.maximo, 'minutos', j.minutos,
    'notas', j.notas, 'duenio', i.nombre, 'duenio_id', i.id, 'mio', i.id = yo.id, 'editable', yo.admin or i.id = yo.id) order by lower(j.nombre)), '[]')
    from piedra_juegos j join piedra_integrantes i on i.id = j.duenio);
end $$;

create or replace function public.piedra_juego_guardar(p_id uuid, p_nombre text, p_minimo int, p_maximo int, p_minutos int, p_notas text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo(); v uuid; v_nombre text := piedra_necesita(p_nombre, 'el nombre del juego');
begin
  if p_minimo > p_maximo then raise exception 'El mínimo de jugadores no puede ser mayor que el máximo.'; end if;
  if p_id is null then
    insert into piedra_juegos (nombre, minimo, maximo, minutos, notas, duenio) values (v_nombre, p_minimo, p_maximo, p_minutos, left(coalesce(p_notas, ''), 500), yo.id) returning id into v;
  else
    perform piedra_permiso((select duenio from piedra_juegos where id = p_id));
    update piedra_juegos set nombre = v_nombre, minimo = p_minimo, maximo = p_maximo, minutos = p_minutos, notas = left(coalesce(p_notas, ''), 500) where id = p_id returning id into v;
  end if;
  return v;
end $$;

create or replace function public.piedra_juego_borrar(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform piedra_permiso((select duenio from piedra_juegos where id = p_id));
  delete from piedra_juegos where id = p_id;
end $$;

-- ---------- Juntadas ----------

create or replace function public.piedra_juntadas_lista() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'titulo', j.titulo, 'fecha', j.fecha, 'notas', j.notas, 'cancelada', j.cancelada,
      'casa', c.id, 'lugar', coalesce(c.nombre, j.lugar), 'direccion', coalesce(c.direccion, ''), 'organiza', o.nombre,
      'editable', yo.admin or j.creador is not distinct from yo.id,
      'mi_respuesta', (select a.respuesta from piedra_asistencias a where a.juntada = j.id and a.integrante = yo.id),
      'respuestas', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'nombre', i.nombre, 'respuesta', a.respuesta) order by lower(i.nombre)), '[]')
        from piedra_integrantes i left join piedra_asistencias a on a.integrante = i.id and a.juntada = j.id
        where a.respuesta is not null or exists (select 1 from piedra_sesiones s where s.integrante = i.id)),
      'cosas', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'tipo', x.tipo, 'texto', coalesce(g.nombre, x.texto), 'juego', x.juego,
          'lleva', l.nombre, 'lo_llevo', x.lleva is not distinct from yo.id,
          'borrable', yo.admin or coalesce(yo.id in (x.propuso, x.lleva, j.creador), false)) order by x.creado), '[]')
        from piedra_cosas x left join piedra_juegos g on g.id = x.juego left join piedra_integrantes l on l.id = x.lleva where x.juntada = j.id))
    order by j.fecha), '[]')
    from piedra_juntadas j left join piedra_casas c on c.id = j.casa left join piedra_integrantes o on o.id = j.creador
    where j.fecha > now() - interval '90 days');
end $$;

create or replace function public.piedra_juntada_guardar(p_id uuid, p_titulo text, p_fecha timestamptz, p_casa uuid, p_lugar text, p_notas text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo(); j piedra_juntadas; v uuid; v_titulo text := piedra_necesita(p_titulo, 'el título');
begin
  if p_id is null then
    insert into piedra_juntadas (titulo, fecha, casa, lugar, notas, creador)
      values (v_titulo, p_fecha, p_casa, left(coalesce(p_lugar, ''), 300), left(coalesce(p_notas, ''), 1000), yo.id) returning id into v;
    insert into piedra_asistencias (juntada, integrante, respuesta) values (v, yo.id, 'si');
  else
    select * into j from piedra_juntadas where id = p_id;
    if j.id is null then raise exception 'Esa juntada ya no existe.'; end if;
    perform piedra_permiso(j.creador);
    update piedra_juntadas set titulo = v_titulo, fecha = p_fecha, casa = p_casa, lugar = left(coalesce(p_lugar, ''), 300),
      notas = left(coalesce(p_notas, ''), 1000), cancelada = false where id = p_id returning id into v;
    if j.fecha <> p_fecha then delete from piedra_asistencias where juntada = p_id and integrante <> yo.id; end if;   -- cambió la fecha: se pregunta de nuevo
  end if;
  return v;
end $$;

create or replace function public.piedra_juntada_cancelar(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform piedra_permiso((select creador from piedra_juntadas where id = p_id));
  update piedra_juntadas set cancelada = true where id = p_id;
end $$;

create or replace function public.piedra_asistir(p_juntada uuid, p_respuesta text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo();
begin
  if not exists (select 1 from piedra_juntadas where id = p_juntada and not cancelada) then raise exception 'Esa juntada se canceló.'; end if;
  insert into piedra_asistencias (juntada, integrante, respuesta) values (p_juntada, yo.id, p_respuesta)
    on conflict (juntada, integrante) do update set respuesta = excluded.respuesta;
  if p_respuesta = 'no' then update piedra_cosas set lleva = null where juntada = p_juntada and lleva = yo.id; end if;   -- no va: hay que buscar quién lo lleve
end $$;

/* Suma un juego, una bebida, una comida u otra cosa. p_lo_llevo: lo lleva quien lo agrega. */
create or replace function public.piedra_cosa_agregar(p_juntada uuid, p_tipo text, p_texto text, p_juego uuid, p_lo_llevo boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo(); v_texto text := p_texto;
begin
  if not exists (select 1 from piedra_juntadas where id = p_juntada and not cancelada) then raise exception 'Esa juntada se canceló.'; end if;
  if p_juego is not null then select nombre into v_texto from piedra_juegos where id = p_juego; end if;
  if (select count(*) from piedra_cosas where juntada = p_juntada) >= 100 then raise exception 'Ya hay demasiadas cosas anotadas.'; end if;
  insert into piedra_cosas (juntada, tipo, texto, juego, propuso, lleva)
    values (p_juntada, p_tipo, piedra_necesita(v_texto, 'qué se lleva'), p_juego, yo.id, case when p_lo_llevo then yo.id end)
    on conflict (juntada, juego) do nothing;
end $$;

create or replace function public.piedra_cosa_llevar(p_id uuid, p_lo_llevo boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo();
begin
  update piedra_cosas set lleva = case when p_lo_llevo then yo.id end where id = p_id and (lleva is null or lleva = yo.id);
  if not found then raise exception 'Eso ya lo lleva otra persona.'; end if;
end $$;

create or replace function public.piedra_cosa_borrar(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo();
begin
  delete from piedra_cosas x using piedra_juntadas j where x.id = p_id and j.id = x.juntada and (yo.admin or yo.id in (x.propuso, x.lleva, j.creador));
  if not found then raise exception 'Solo puede sacarlo quien lo propuso.'; end if;
end $$;

-- ---------- Avisos ----------
-- Se anotan solos cuando cambia una juntada, una reunión de D&D o una respuesta. Nunca se avisa a quien hizo el cambio.

create or replace function public.piedra_quien() returns uuid
language sql stable security definer set search_path = public, pg_temp as
$$ select integrante from piedra_sesiones where uid = auth.uid() $$;

create or replace function public.piedra_al_cambiar_juntada() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_titulo text; v_texto text := '¿Podés ir? Tocá para responder.';
begin
  if tg_op = 'INSERT' then v_titulo := 'Nueva juntada: ' || new.titulo;
  elsif new.cancelada and not old.cancelada then v_titulo := 'Juntada cancelada'; v_texto := new.titulo;
  elsif not new.cancelada and (old.cancelada or new.fecha <> old.fecha or (new.casa is not null and new.casa is distinct from old.casa)
      or (new.casa is null and new.lugar <> old.lugar)) then v_titulo := 'Cambió la juntada: ' || new.titulo;
  else return new; end if;
  if not new.cancelada then
    v_texto := coalesce((select 'En ' || nombre || '. ' from piedra_casas where id = new.casa), case when new.lugar <> '' then 'En ' || new.lugar || '. ' end, '') || v_texto;
  end if;
  insert into piedra_avisos (para, titulo, texto, fecha, donde, ref)
    select id, v_titulo, v_texto, new.fecha, 'grupo', new.id from piedra_integrantes where id is distinct from piedra_quien();
  delete from piedra_avisos where creado < now() - interval '30 days';
  return new;
end $$;

create or replace function public.piedra_al_cambiar_reunion() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_titulo text; v_texto text := '¿Podés venir? Tocá para responder.';
begin
  if tg_op = 'INSERT' then v_titulo := 'D&D: ' || new.titulo;
  elsif new.cancelada and not old.cancelada then v_titulo := 'D&D: reunión cancelada'; v_texto := new.titulo;
  elsif not new.cancelada and (old.cancelada or new.fecha <> old.fecha or new.lugar <> old.lugar) then v_titulo := 'D&D: cambió ' || new.titulo;
  else return new; end if;
  insert into piedra_avisos (para, titulo, texto, fecha, donde, ref)
    select id, v_titulo, v_texto, new.fecha, 'dnd', new.id from piedra_integrantes where miembro is not null and id is distinct from piedra_quien();
  return new;
end $$;

create or replace function public.piedra_al_responder() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_que text := case new.respuesta when 'si' then ' va' when 'no' then ' no puede ir' else ' quizás vaya' end;
begin
  if tg_op = 'UPDATE' then if new.respuesta = old.respuesta then return new; end if; end if;
  if tg_table_name = 'piedra_asistencias' then
    insert into piedra_avisos (para, titulo, texto, fecha, donde, ref)
      select j.creador, i.nombre || v_que, j.titulo, j.fecha, 'grupo', j.id from piedra_juntadas j, piedra_integrantes i
      where j.id = new.juntada and i.id = new.integrante and j.creador is not null and j.creador <> i.id;
  else
    insert into piedra_avisos (para, titulo, texto, fecha, donde, ref)
      select dm.id, i.nombre || v_que, r.titulo, r.fecha, 'dnd', r.id from krabor_reuniones r, piedra_integrantes i, piedra_integrantes dm join krabor_miembros x on x.id = dm.miembro and x.es_dm
      where r.id = new.reunion and i.miembro = new.miembro and dm.id <> i.id;
  end if;
  return new;
end $$;

create or replace trigger piedra_avisar after insert or update on public.piedra_juntadas for each row execute function public.piedra_al_cambiar_juntada();
create or replace trigger piedra_avisar after insert or update on public.krabor_reuniones for each row execute function public.piedra_al_cambiar_reunion();
create or replace trigger piedra_avisar after insert or update on public.piedra_asistencias for each row execute function public.piedra_al_responder();
create or replace trigger piedra_avisar after insert or update on public.krabor_asistencias for each row execute function public.piedra_al_responder();

/* Avisos posteriores a p_desde. Con null no devuelve ninguno: solo dice desde dónde empezar. */
create or replace function public.piedra_avisos_nuevos(p_desde bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo();
begin
  return jsonb_build_object('ultimo', (select coalesce(max(id), 0) from piedra_avisos where para = yo.id),
    'avisos', (select coalesce(jsonb_agg(to_jsonb(a) order by a.id), '[]') from (
      select id, titulo, texto, fecha, donde, ref from piedra_avisos where para = yo.id and id > p_desde order by id desc limit 10) a));
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as firma, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'piedra\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.firma);
    if f.proname not in ('piedra_yo', 'piedra_yo_admin', 'piedra_permiso', 'piedra_necesita', 'piedra_quien') and f.proname not like 'piedra\_al\_%' then
      execute format('grant execute on function %s to authenticated', f.firma);
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
select 'La Piedra está lista' as resultado;
