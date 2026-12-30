-- Dragones, versión 1.0: D&D se va de La Piedra Autista y pasa a tener su propia app.
-- Correr DESPUÉS de 6-mundos.sql, en Supabase → SQL Editor → Run. Se puede repetir sin perder datos.
-- Se hace todo o nada: si algo falla, la base queda como estaba.
--
-- AL TERMINAR, el resultado de abajo muestra el código con que entra a Dragones quien dirige cada mundo. Si se pierde, volver a correr este archivo
-- o:  select * from public.dragones_al_codigos_dm();
--
-- Quién es quién, de ahora en más:
-- - La Piedra: una persona del grupo (piedra_integrantes) con sus celulares (piedra_sesiones). Igual que siempre.
-- - Dragones: no hay «personas», hay jugadores de cada mundo (krabor_miembros). Un código abre UN jugador de UN mundo en ese celular (dragones_accesos).
--   Quien juega en tres mundos pone tres códigos. Por eso, un código que da el DM de un mundo nunca puede abrir otro mundo ni nada del grupo.
-- - Las funciones krabor_* sirven para las dos entradas; las piedra_*, solo para el grupo; las dragones_*, solo para Dragones.
--   Todo se decide en un lugar: krabor_mios (en qué mundos estoy y como quién).
--
-- Las versiones 3.x de La Piedra, su web, el Oráculo y el módulo de Foundry siguen andando sin tocarlos.

begin;

do $$ begin
  if to_regclass('public.krabor_mundos') is null then
    raise exception 'Antes de este archivo hay que correr los anteriores, en orden: 1, 2, 3, 4, 5 y 6.';
  end if;
end $$;

-- ---------- Tablas ----------

create table if not exists public.dragones_sesiones (   -- un celular o navegador con Dragones
  uid uuid primary key,
  creado timestamptz not null default now()
);
create table if not exists public.dragones_accesos (    -- qué jugador es ese celular en cada mundo
  uid uuid not null references public.dragones_sesiones(uid) on delete cascade,
  mundo uuid not null,
  miembro text not null,
  creado timestamptz not null default now(),
  primary key (uid, mundo),
  foreign key (mundo, miembro) references public.krabor_miembros (mundo, id) on delete cascade
);
create index if not exists dragones_accesos_miembro on public.dragones_accesos (miembro);
create table if not exists public.dragones_avisos (     -- como piedra_avisos, pero para un jugador
  id bigint generated always as identity primary key,
  mundo uuid not null,
  miembro text not null,
  titulo text not null,
  texto text not null default '',
  fecha timestamptz,
  donde text not null default 'dnd',   -- dnd | mensaje
  ref uuid not null,
  creado timestamptz not null default now(),
  foreign key (mundo, miembro) references public.krabor_miembros (mundo, id) on delete cascade
);
create index if not exists dragones_avisos_miembro on public.dragones_avisos (miembro, id);
create table if not exists public.dragones_push_suscripciones (   -- igual que piedra_push_suscripciones
  id uuid primary key default gen_random_uuid(),
  uid uuid not null unique references public.dragones_sesiones(uid) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  visto timestamptz not null default now()
);
create table if not exists public.dragones_push_envios (   -- la cola. Los números arrancan lejos de los de piedra_push_envios: la función piedra-push devuelve solo el número
  id bigint generated always as identity (start with 1000000000000) primary key,
  aviso bigint not null references public.dragones_avisos(id) on delete cascade,
  suscripcion uuid not null references public.dragones_push_suscripciones(id) on delete cascade,
  intentos int not null default 0,
  proximo timestamptz not null default now(),
  unique (aviso, suscripcion)
);
create index if not exists dragones_push_envios_suscripcion on public.dragones_push_envios (suscripcion);

alter table public.krabor_miembros add column if not exists apodo text;            -- cómo quiere que lo vean. null = como en Foundry
alter table public.krabor_consultas add column if not exists uid uuid;             -- desde qué celular se preguntó
alter table public.krabor_consultas add column if not exists vigente boolean not null default true;   -- false = ese jugador pasó a otra persona, que no las tiene que ver
alter table public.piedra_errores add column if not exists app text not null default 'piedra';        -- cada app ve solo sus errores
alter table public.piedra_push_suscripciones add column if not exists sin_dnd boolean not null default false;   -- La Piedra 4 en adelante: nada de D&D
create index if not exists krabor_consultas_uid on public.krabor_consultas (uid, creado);

do $$ declare t text; begin
  foreach t in array array['sesiones', 'accesos', 'avisos', 'push_suscripciones', 'push_envios'] loop
    execute format('alter table public.dragones_%s enable row level security', t);
    execute format('revoke all on public.dragones_%s from anon, authenticated', t);
  end loop;
end $$;

-- ---------- Funciones que cambian de forma ----------
-- De paso son la traba para las copias viejas de los archivos 3 y 6 guardadas en el SQL Editor, que no tienen el control del principio:
-- devuelven otro tipo que antes, y al querer reemplazarlas la base da error y no se corre nada de ese archivo.

drop function if exists public.krabor_juntar(text, text);
drop function if exists public.krabor_ligar(uuid, text);
drop function if exists public.piedra_errores_borrar();
drop function if exists public.piedra_push_guardar(text, text, text);

-- ---------- Quién pregunta ----------

/* En qué mundos estoy y como qué jugador: por Dragones o, en las versiones 3.x, por La Piedra. */
create or replace function public.krabor_mios() returns table (mundo uuid, miembro text)
language sql stable security definer set search_path = public, pg_temp as $$
  select a.mundo, a.miembro from dragones_accesos a where a.uid = auth.uid()
  union all
  select p.mundo, p.miembro from piedra_sesiones s join krabor_participantes p on p.integrante = s.integrante
    where s.uid = auth.uid() and not exists (select 1 from dragones_accesos a where a.uid = auth.uid() and a.mundo = p.mundo)
$$;

create or replace function public.dragones_yo() returns uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from dragones_sesiones where uid = auth.uid()) then
    raise exception 'Este celular no entró a Dragones.' using errcode = 'P0001', hint = 'sin_grupo';
  end if;
  return auth.uid();
end $$;

/* Quién administra Dragones (el registro de errores): quien dirige el mundo principal. No le da acceso a los mundos de otros. */
create or replace function public.dragones_es_admin() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from dragones_accesos a join krabor_miembros m on m.id = a.miembro and m.es_dm join krabor_mundos w on w.id = a.mundo and w.principal where a.uid = auth.uid())
$$;

/* Quién soy en un mundo. Con null, en el más antiguo en que participo. Un mundo ajeno y uno que no existe dan el mismo error. */
create or replace function public.krabor_yo_en(p_mundo uuid) returns public.krabor_miembros
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m krabor_miembros;
begin
  select x.* into m from krabor_mios() p join krabor_miembros x on x.id = p.miembro join krabor_mundos w on w.id = p.mundo
    where p_mundo is null or p.mundo = p_mundo
    order by w.archivado is not null, not w.principal, w.creado, w.id limit 1;
  if m.id is null then
    raise exception '%', case when p_mundo is null then 'Este celular no está unido a la campaña.' else 'No participás en ese mundo.' end
      using errcode = 'P0001', hint = 'sin_sesion';
  end if;
  return m;
end $$;

/* Puede cambiar los datos de un mundo: solo su DM. Administrar el grupo de La Piedra ya no tiene nada que ver con D&D. */
create or replace function public.krabor_puede_editar(p_mundo uuid) returns public.krabor_mundos
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m krabor_miembros; w krabor_mundos;
begin
  if p_mundo is null then raise exception 'Ese mundo no existe.'; end if;
  m := krabor_dm_en(p_mundo);
  select * into w from krabor_mundos where id = m.mundo;
  return w;
end $$;

/* Igual que en el archivo 6; lo único que cambia es de dónde sale `yo`. */
create or replace function public.krabor_ver_wiki(p_mundo uuid) returns table (pagina text)
language sql stable security definer set search_path = public, pg_temp as $$
  with yo as (
    select p.mundo, m.id as miembro, m.es_dm, w.sistema from krabor_mios() p join krabor_miembros m on m.id = p.miembro join krabor_mundos w on w.id = p.mundo
  ), jugadores as (   -- los usuarios de Foundry que no son DM, de cada mundo
    select mundo, array_agg(id) as todos from krabor_miembros where not es_dm and not manual group by mundo
  ), reglas as (
    select w.id, first_value(w.mundo) over (partition by o.sistema, krabor_norm(w.grupo), krabor_norm(w.titulo)
        order by coalesce(w.mundo = p_mundo, false) desc, not o.principal, o.creado, o.id) = w.mundo as elegida
    from krabor_wiki w join krabor_mundos o on o.id = w.mundo left join jugadores j on j.mundo = w.mundo
    where w.seccion = 'reglas' and o.sistema in (select yo.sistema from yo where p_mundo is null or yo.mundo = p_mundo)
      and (exists (select 1 from yo where yo.mundo = w.mundo and (yo.es_dm or yo.miembro = any (w.usuarios)))
        or (cardinality(w.usuarios) > 0 and w.usuarios @> j.todos))
  )
  select r.id from reglas r where r.elegida
  union all
  select w.id from krabor_wiki w join yo on yo.mundo = w.mundo
    where w.mundo = p_mundo and w.seccion <> 'reglas' and (yo.es_dm or yo.miembro = any (w.usuarios))
$$;

-- ---------- Miembros: entrar, juntar y sincronizar ----------

/* Saca a quien usaba ese jugador, en las dos apps. Sus preguntas al Oráculo quedan guardadas, pero no las ve quien venga después. */
create or replace function public.krabor_soltar(p_miembro text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from krabor_participantes where miembro = p_miembro;
  delete from dragones_accesos where miembro = p_miembro;
  update krabor_consultas set vigente = false where miembro = p_miembro and integrante is null;
end $$;

/* Pasa lo de un jugador sumado a mano (quien lo usa, respuestas y preguntas) a un usuario de Foundry del mismo mundo. */
create function public.krabor_juntar(p_manual text, p_foundry text) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  -- Si el sumado a mano ya lo usa alguien, esa persona reemplaza a la que estuviera en el de Foundry
  if exists (select 1 from krabor_participantes where miembro = p_manual) or exists (select 1 from dragones_accesos where miembro = p_manual) then
    perform krabor_soltar(p_foundry);
  end if;
  update krabor_participantes set miembro = p_foundry where miembro = p_manual;
  update dragones_accesos set miembro = p_foundry where miembro = p_manual;
  update dragones_avisos set miembro = p_foundry where miembro = p_manual;
  update krabor_asistencias a set miembro = p_foundry where a.miembro = p_manual
    and not exists (select 1 from krabor_asistencias b where b.reunion = a.reunion and b.miembro = p_foundry);
  update krabor_consultas set miembro = p_foundry where miembro = p_manual;
  update krabor_miembros f set apodo = coalesce(f.apodo, m.apodo, m.nombre) from krabor_miembros m where f.id = p_foundry and m.id = p_manual
    and exists (select 1 from dragones_accesos where miembro = p_foundry);
  delete from krabor_miembros where id = p_manual and manual;
  return true;
end $$;

/* Deja a una persona del grupo como ese usuario de Foundry (versiones 3.x). Si estaba sumada a mano, se lleva lo suyo. */
create function public.krabor_ligar(p_integrante uuid, p_miembro text) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare m krabor_miembros; v_antes krabor_miembros;
begin
  select * into m from krabor_miembros where id = p_miembro;
  select x.* into v_antes from krabor_miembros x join krabor_participantes p on p.miembro = x.id where p.integrante = p_integrante and p.mundo = m.mundo;
  if v_antes.id = m.id then return true; end if;
  if v_antes.manual then return krabor_juntar(v_antes.id, m.id); end if;
  if exists (select 1 from krabor_participantes where miembro = m.id) then perform krabor_soltar(m.id); end if;   -- era de otra persona
  insert into krabor_participantes (integrante, mundo, miembro) values (p_integrante, m.mundo, m.id)
    on conflict (integrante, mundo) do update set miembro = excluded.miembro;
  return true;
end $$;

/* Lo que sube el módulo de Foundry. La clave dice de qué mundo es: nada de lo que se haga acá sale de ese mundo. */
create or replace function public.krabor_sync(p_clave text, p_lote jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  w krabor_mundos; pre text; v_id text := nullif(trim(p_lote->>'mundo_id'), ''); v_nombre text := nullif(trim(p_lote->>'mundo'), '');
  v_dm_foundry text; v_dm_manual text;
begin
  select * into w from krabor_mundos where clave = p_clave for update;
  if w.id is null then raise exception 'La clave de sincronización no es correcta.'; end if;

  -- Que la clave de un mundo no se use desde otro: pisaría todo. Los módulos viejos no mandan el id, así que se compara el nombre
  if (v_id is not null and w.foundry is not null and v_id <> w.foundry)
    or ((v_id is null or w.foundry is null) and w.foundry_nombre is not null and v_nombre is distinct from w.foundry_nombre and (v_id is not null or v_nombre is not null))
    or (w.foundry_nombre is null and w.foundry is null and exists (select 1 from krabor_mundos o where o.id <> w.id and o.archivado is null
      and o.foundry_nombre = v_nombre and (v_id is null or o.foundry is null or o.foundry = v_id))) then
    raise exception 'Esa clave es de otro mundo. No se subió nada. En Dragones entrá al mundo que corresponde, tocá el engranaje y «Conectar con Foundry», y copiá su clave.';
  end if;

  if v_nombre is not null then
    update krabor_mundos set foundry = coalesce(v_id, foundry), foundry_nombre = v_nombre,
      -- El nombre que se haya puesto en la app no se pisa
      nombre = case when nombre = foundry_nombre or (principal and foundry_nombre is null and sincronizado is null) then left(v_nombre, 80) else nombre end where id = w.id;
  end if;
  if nullif(trim(p_lote->>'sistema'), '') is not null then
    update krabor_mundos set sistema = lower(left(trim(p_lote->>'sistema'), 60)), sistema_nombre = case when lower(trim(p_lote->>'sistema')) = 'dnd5e' then 'D&D 5e'
      else left(coalesce(nullif(trim(p_lote->>'sistema_nombre'), ''), trim(p_lote->>'sistema')), 60) end where id = w.id;
  end if;
  if jsonb_typeof(p_lote->'firebase') = 'object' then update krabor_ajustes set firebase = p_lote->'firebase' where id = 1; end if;

  -- Dos mundos pueden tener los mismos ids (por ejemplo, si uno es copia del otro): fuera del principal llevan adelante el id del mundo
  pre := case when w.principal then '' else w.id || ':' end;

  if p_lote ? 'usuarios' then
    insert into krabor_miembros (id, nombre, es_dm, codigo, mundo)
      select pre || (u->>'id'), u->>'nombre', (u->>'es_dm')::boolean, krabor_codigo(), w.id from jsonb_array_elements(p_lote->'usuarios') u
      on conflict (id) do update set nombre = excluded.nombre, es_dm = excluded.es_dm, manual = false where krabor_miembros.mundo = w.id;
    delete from krabor_miembros where mundo = w.id and not manual and id not in (select pre || (u->>'id') from jsonb_array_elements(p_lote->'usuarios') u);
    -- Mundo creado en la app: si hay un solo DM de cada lado, es la misma persona. A los jugadores los empareja el DM
    select min(id) into v_dm_foundry from krabor_miembros where mundo = w.id and es_dm and not manual having count(*) = 1;
    select min(id) into v_dm_manual from krabor_miembros where mundo = w.id and es_dm and manual having count(*) = 1;
    if v_dm_foundry is not null and v_dm_manual is not null and not exists (select 1 from krabor_participantes where miembro = v_dm_foundry)
      and not exists (select 1 from dragones_accesos where miembro = v_dm_foundry) then
      perform krabor_juntar(v_dm_manual, v_dm_foundry);
    end if;
  end if;

  if p_lote ? 'fichas' then
    insert into krabor_fichas (id, nombre, usuarios, datos, actualizado, mundo)
      select pre || (f->>'id'), f->>'nombre', array(select pre || x from jsonb_array_elements_text(f->'usuarios') x), f->'datos', now(), w.id
      from jsonb_array_elements(p_lote->'fichas') f
      on conflict (id) do update set nombre = excluded.nombre, usuarios = excluded.usuarios, datos = excluded.datos, actualizado = now() where krabor_fichas.mundo = w.id;
  end if;
  if p_lote ? 'wiki' then
    insert into krabor_wiki (id, seccion, grupo, titulo, contenido, usuarios, orden, mundo)
      select pre || (e->>'id'), e->>'seccion', e->>'grupo', e->>'titulo', e->>'contenido',
        array(select pre || x from jsonb_array_elements_text(e->'usuarios') x), (e->>'orden')::double precision, w.id
      from jsonb_array_elements(p_lote->'wiki') e
      on conflict (id) do update set seccion = excluded.seccion, grupo = excluded.grupo, titulo = excluded.titulo,
        contenido = excluded.contenido, usuarios = excluded.usuarios, orden = excluded.orden where krabor_wiki.mundo = w.id;
  end if;

  -- Listas completas de lo que existe hoy en Foundry: lo que no figura se borra, siempre dentro de este mundo
  if p_lote ? 'ids_fichas' then
    delete from krabor_fichas where mundo = w.id and id not in (select pre || x from jsonb_array_elements_text(p_lote->'ids_fichas') x);
  end if;
  if p_lote ? 'ids_wiki' then
    delete from krabor_wiki where mundo = w.id and id not in (select pre || x from jsonb_array_elements_text(p_lote->'ids_wiki') x);
    update krabor_mundos set sincronizado = now() where id = w.id;
  end if;

  return jsonb_build_object('miembros', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'nombre', m.nombre, 'es_dm', m.es_dm, 'codigo', m.codigo,
      'celulares', (select count(*) from krabor_participantes p join piedra_sesiones s on s.integrante = p.integrante where p.miembro = m.id)
        + (select count(*) from dragones_accesos a where a.miembro = m.id)) order by m.es_dm desc, m.nombre), '[]')
    from krabor_miembros m where m.mundo = w.id and not m.manual));
end $$;

-- ---------- Los mundos ----------

/* Los mundos en que participo, y nada más. */
create or replace function public.krabor_mundos_lista() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_grupo boolean := piedra_quien() is not null;
begin
  if not v_grupo then
    if not exists (select 1 from dragones_sesiones where uid = auth.uid()) then perform piedra_yo(); end if;   -- ni una app ni la otra: el error de siempre
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'nombre', w.nombre, 'descripcion', w.descripcion, 'sistema', w.sistema, 'sistema_nombre', w.sistema_nombre,
      'archivado', w.archivado is not null, 'conectado', w.foundry_nombre is not null, 'participo', true, 'es_dm', m.es_dm, 'soy', coalesce(m.apodo, m.nombre), 'editable', m.es_dm,
      'dirige', (select string_agg(coalesce(case when v_grupo then i.nombre end, x.apodo, x.nombre), ', ' order by x.nombre) from krabor_miembros x
          left join krabor_participantes d on d.miembro = x.id left join piedra_integrantes i on i.id = d.integrante
        where x.mundo = w.id and x.es_dm and (d.miembro is not null or exists (select 1 from dragones_accesos a where a.miembro = x.id))),
      'proxima', (select jsonb_build_object('titulo', r.titulo, 'fecha', r.fecha,
          'mi_respuesta', (select a.respuesta from krabor_asistencias a where a.reunion = r.id and a.miembro = m.id))
        from krabor_reuniones r where r.mundo = w.id and not r.cancelada and r.fecha > now() - interval '6 hours' order by r.fecha limit 1))
    order by w.archivado is not null, not w.principal, w.creado, w.id), '[]')
    from krabor_mios() p join krabor_mundos w on w.id = p.mundo join krabor_miembros m on m.id = p.miembro);
end $$;

/*
 * Crea un mundo (quien lo crea queda como su DM) o cambia sus datos (solo su DM).
 * Lo puede crear quien ya dirige alguno. En las versiones 3.x de La Piedra, quien administra el grupo.
 */
create or replace function public.krabor_mundo_guardar(p_id uuid, p_nombre text, p_descripcion text, p_sistema text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  yo piedra_integrantes; w krabor_mundos; v_miembro text; v_quien text; v_nombre text := left(piedra_necesita(p_nombre, 'el nombre del mundo'), 80);
  v_visto text := left(piedra_necesita(p_sistema, 'el sistema de juego'), 60); v_sistema text;
begin
  v_sistema := lower(v_visto);
  if regexp_replace(krabor_norm(v_visto), '[^a-z0-9]', '', 'g') in ('dnd5e', 'dd5e', 'dyd5e', 'dnd5', 'dd5') then v_sistema := 'dnd5e'; v_visto := 'D&D 5e'; end if;
  if p_id is null then
    if exists (select 1 from dragones_sesiones where uid = auth.uid()) then
      select coalesce(m.apodo, m.nombre) into v_quien from dragones_accesos a join krabor_miembros m on m.id = a.miembro and m.es_dm where a.uid = auth.uid() order by a.creado limit 1;
      if v_quien is null then raise exception 'Para crear un mundo hay que dirigir alguno. Pedile a tu DM que te sume uno.'; end if;
    else
      yo := piedra_yo_admin(); v_quien := yo.nombre;
    end if;
    if (select count(*) from krabor_mundos) >= 50 then raise exception 'Ya hay demasiados mundos.'; end if;
    insert into krabor_mundos (nombre, descripcion, sistema, sistema_nombre, creado) values (v_nombre, left(trim(coalesce(p_descripcion, '')), 300), v_sistema, v_visto, clock_timestamp()) returning * into w;
    v_miembro := w.id || ':mano-' || gen_random_uuid();
    insert into krabor_miembros (id, nombre, es_dm, mundo, manual) values (v_miembro, v_quien, true, w.id, true);
    if yo.id is null then insert into dragones_accesos (uid, mundo, miembro) values (auth.uid(), w.id, v_miembro);
    else insert into krabor_participantes (integrante, mundo, miembro) values (yo.id, w.id, v_miembro); end if;
  else
    w := krabor_puede_editar(p_id);
    -- Conectado con Foundry, el sistema lo dice Foundry
    update krabor_mundos set nombre = v_nombre, descripcion = left(trim(coalesce(p_descripcion, '')), 300),
      sistema = case when foundry_nombre is null then v_sistema else sistema end, sistema_nombre = case when foundry_nombre is null then v_visto else sistema_nombre end where id = w.id;
  end if;
  return w.id;
end $$;

/*
 * Cambia la clave y suelta el mundo de Foundry, para poder conectar otro. La gente sigue adentro, con sus respuestas:
 * queda como sumada a mano hasta la próxima subida. Si se conecta el mismo mundo de Foundry, todo vuelve a su lugar solo.
 */
create or replace function public.krabor_mundo_clave_cambiar(p_mundo uuid) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare m krabor_miembros := krabor_dm_en(p_mundo); v text;
begin
  update krabor_mundos set clave = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), foundry = null, foundry_nombre = null where id = m.mundo returning clave into v;
  delete from krabor_miembros x where x.mundo = m.mundo and not x.manual and not exists (select 1 from krabor_participantes p where p.miembro = x.id)
    and not exists (select 1 from dragones_accesos a where a.miembro = x.id);
  update krabor_miembros set manual = true, codigo = null where mundo = m.mundo and not manual;   -- los sumados a mano que todavía no entraron conservan su código
  return v;
end $$;

/* De las versiones 3.x: suma a alguien del grupo. En Dragones se usa dragones_jugador_sumar. */
create or replace function public.krabor_jugador_sumar(p_mundo uuid, p_integrante uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare m krabor_miembros := krabor_dm_en(p_mundo); yo piedra_integrantes := piedra_yo(); v_nombre text; v_miembro text; v_mundo text;
begin
  select nombre into v_nombre from piedra_integrantes where id = p_integrante;
  if v_nombre is null then raise exception 'Esa persona ya no está en el grupo.'; end if;
  if exists (select 1 from krabor_participantes where mundo = m.mundo and integrante = p_integrante) then return; end if;
  v_miembro := m.mundo || ':mano-' || gen_random_uuid();
  insert into krabor_miembros (id, nombre, mundo, manual) values (v_miembro, v_nombre, m.mundo, true);
  insert into krabor_participantes (integrante, mundo, miembro) values (p_integrante, m.mundo, v_miembro);
  select nombre into v_mundo from krabor_mundos where id = m.mundo;
  insert into piedra_avisos (para, titulo, texto, donde, ref, mundo) values (p_integrante, 'Te sumaron a ' || v_mundo, 'Ya podés entrar desde la pestaña D&D.', 'dnd', m.mundo, m.mundo);
end $$;

/* Los sumados a mano se llaman como en el grupo, mientras no hayan entrado a Dragones: ahí cada uno se cambia el nombre solo */
create or replace function public.piedra_al_cambiar_nombre() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update krabor_miembros m set nombre = new.nombre from krabor_participantes p where p.integrante = new.id and m.id = p.miembro and m.manual
    and not exists (select 1 from dragones_accesos a where a.miembro = m.id);
  return new;
end $$;

-- ---------- Lo de siempre, para las dos entradas ----------

/* Quién soy en un mundo. `mundo` es el nombre: así lo esperan las versiones anteriores. */
create or replace function public.krabor_perfil(p_mundo uuid default null, p_general boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m krabor_miembros := krabor_yo_en(case when p_general then null else p_mundo end);
begin
  if p_general then
    return jsonb_build_object('general', true, 'sistemas', (select jsonb_agg(distinct w.sistema_nombre) from krabor_mios() p join krabor_mundos w on w.id = p.mundo));
  end if;
  return (select jsonb_build_object('id', m.id, 'nombre', coalesce(m.apodo, m.nombre), 'es_dm', m.es_dm, 'mundo', w.nombre, 'mundo_id', w.id, 'sistema', w.sistema, 'sistema_nombre', w.sistema_nombre,
    'firebase', (select firebase from krabor_ajustes where id = 1), 'sincronizado', w.sincronizado) from krabor_mundos w where w.id = m.mundo);
end $$;

/* `integrante` y `persona` son del grupo de La Piedra: solo los recibe quien pregunta desde ahí. `dragones` = en cuántos dispositivos entró a Dragones. */
create or replace function public.krabor_miembros_lista(p_mundo uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare dm krabor_miembros := krabor_dm_en(p_mundo); v_grupo boolean := piedra_quien() is not null;
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'nombre', m.nombre, 'apodo', m.apodo, 'es_dm', m.es_dm, 'codigo', m.codigo, 'manual', m.manual,
      'integrante', case when v_grupo then i.id end, 'persona', case when v_grupo then i.nombre end, 'soy_yo', m.id = dm.id, 'dragones', d.n,
      'celulares', (select count(*) from piedra_sesiones s where s.integrante = i.id) + d.n) order by m.es_dm desc, m.nombre), '[]')
    from krabor_miembros m left join krabor_participantes p on p.miembro = m.id left join piedra_integrantes i on i.id = p.integrante
      cross join lateral (select count(*) as n from dragones_accesos a where a.miembro = m.id) d where m.mundo = dm.mundo);
end $$;

/* Un código nuevo para ese jugador: abre solo ese mundo. El anterior, si no se usó, deja de servir. p_desvincular = sacar antes a quien lo usaba. */
create or replace function public.krabor_invitar(p_miembro text, p_desvincular boolean default false) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare v text := krabor_codigo(); v_mundo uuid; dm krabor_miembros := krabor_yo_en(null);
begin
  select x.mundo into v_mundo from krabor_miembros x join krabor_mios() p on p.mundo = x.mundo where x.id = p_miembro;
  if v_mundo is null then raise exception 'Ese jugador ya no existe.'; end if;
  dm := krabor_dm_en(v_mundo);
  update krabor_miembros set codigo = v where id = p_miembro;
  if p_desvincular and p_miembro <> dm.id then perform krabor_soltar(p_miembro); end if;
  return v;
end $$;

create or replace function public.krabor_reuniones_lista(p_mundo uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m krabor_miembros := krabor_yo_en(p_mundo);
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'titulo', r.titulo, 'fecha', r.fecha, 'lugar', r.lugar, 'notas', r.notas,
      'cancelada', r.cancelada,
      'mi_respuesta', (select a.respuesta from krabor_asistencias a where a.reunion = r.id and a.miembro = m.id),
      'respuestas', (select coalesce(jsonb_agg(jsonb_build_object('nombre', coalesce(x.apodo, x.nombre), 'respuesta', a.respuesta) order by coalesce(x.apodo, x.nombre)), '[]')
        from krabor_miembros x left join krabor_asistencias a on a.miembro = x.id and a.reunion = r.id
        where x.mundo = m.mundo and (a.respuesta is not null or exists (select 1 from dragones_accesos d where d.miembro = x.id)
          or exists (select 1 from krabor_participantes p join piedra_sesiones s on s.integrante = p.integrante where p.miembro = x.id))))
    order by r.fecha), '[]') from krabor_reuniones r where r.mundo = m.mundo and r.fecha > now() - interval '60 days');
end $$;

/* Una reunión de alguno de mis mundos. Si es de otro, para quien pregunta no existe. */
create or replace function public.krabor_reunion_mia(p_id uuid, p_solo_dm boolean) returns public.krabor_reuniones
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r krabor_reuniones; yo krabor_miembros := krabor_yo_en(null);
begin
  select x.* into r from krabor_reuniones x join krabor_mios() p on p.mundo = x.mundo where x.id = p_id;
  if r.id is null then
    if p_solo_dm and not yo.es_dm then raise exception 'Solo el DM puede hacer eso.'; end if;
    raise exception 'Esa reunión ya no existe.';
  end if;
  if p_solo_dm then perform krabor_dm_en(r.mundo); end if;
  return r;
end $$;

-- ---------- Oráculo ----------

/*
 * Las personas del grupo que ya se sabe que son quien usa este celular con Dragones: las que tienen TODOS sus mundos abiertos acá.
 * Sirve solo para que conserven lo que le preguntaron al Oráculo de reglas. Con el código de uno solo de sus mundos no alcanza.
 */
create or replace function public.dragones_soy() returns table (integrante uuid)
language sql stable security definer set search_path = public, pg_temp as $$
  select p.integrante from krabor_participantes p left join dragones_accesos a on a.uid = auth.uid() and a.miembro = p.miembro
    group by p.integrante having bool_and(a.uid is not null)
$$;

/* Las preguntas de quien pregunta: las de este celular, las suyas en el grupo y las de sus jugadores mientras no hayan sido de otra persona. */
create or replace function public.krabor_consultas_mias() returns setof public.krabor_consultas
language sql stable security definer set search_path = public, pg_temp as $$
  select c.* from krabor_consultas c where c.uid = auth.uid() or c.integrante = piedra_quien() or c.integrante in (select s.integrante from dragones_soy() s)
    or (c.vigente and c.miembro in (select m.miembro from krabor_mios() m)
      and (c.integrante is null or c.integrante = (select p.integrante from krabor_participantes p where p.miembro = c.miembro)))
$$;

/* p_general: el Oráculo de reglas, sin mundo. El límite de 40 por día es por persona, entre todos. */
create or replace function public.krabor_consulta_nueva(p_pregunta text, p_mundo uuid default null, p_general boolean default false) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare m krabor_miembros := krabor_yo_en(case when p_general then null else p_mundo end); v_i uuid := piedra_quien(); v uuid;
begin
  if trim(coalesce(p_pregunta, '')) = '' then raise exception 'Escribí una pregunta.'; end if;
  perform 1 from krabor_miembros where id in (select x.miembro from krabor_mios() x) order by id for update;   -- de a una por persona, para que el límite valga
  if (select count(*) from krabor_consultas_mias() where creado > now() - interval '1 day') >= 40 then
    raise exception 'Llegaste al máximo de 40 preguntas por día.';
  end if;
  insert into krabor_consultas (miembro, integrante, uid, pregunta) values (case when not p_general then m.id end, v_i, auth.uid(), left(p_pregunta, 1000)) returning id into v;
  return v;
end $$;

create or replace function public.krabor_consulta_responder(p_id uuid, p_respuesta text, p_fuentes jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if piedra_quien() is null then perform dragones_yo(); end if;
  update krabor_consultas set respuesta = p_respuesta, fuentes = coalesce(p_fuentes, '[]') where id = p_id and (uid = auth.uid() or integrante = piedra_quien()) and respuesta is null;
end $$;

/* La charla de un mundo o la de reglas. Si un usuario de Foundry pasa a otra persona, no ve lo que preguntó la anterior. */
create or replace function public.krabor_consultas_lista(p_mundo uuid default null, p_general boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m krabor_miembros := krabor_yo_en(case when p_general then null else p_mundo end);
begin
  return (select coalesce(jsonb_agg(to_jsonb(c) order by c.creado), '[]') from (
    select x.id, x.pregunta, x.respuesta, x.fuentes, x.creado from krabor_consultas_mias() x
    where x.respuesta is not null and case when p_general then x.miembro is null else x.miembro = m.id end
    order by x.creado desc limit 30) c);
end $$;

-- ---------- El grupo de La Piedra, sin puentes ----------

/*
 * Entrar a un mundo desde La Piedra 3.x. El código del DM ya no da la administración del grupo: con D&D aparte, sería una puerta de una app a la otra.
 * Quien ya administraba sigue igual.
 */
create or replace function public.piedra_dnd_entrar(p_codigo text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo();
begin
  perform krabor_usar_codigo(p_codigo, yo.id);
  return piedra_perfil();
end $$;

/* Ya no se entra al grupo con un código de D&D: solo con la invitación o con un código de cambio de celular. */
create or replace function public.krabor_unirse(p_codigo text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m krabor_miembros; v_i uuid := piedra_quien();
begin
  if auth.uid() is null then raise exception 'Falta iniciar sesión.'; end if;
  if v_i is null then raise exception 'Ese código no existe o ya se usó. Al grupo se entra con el enlace de invitación; los códigos de D&D se ponen en la app Dragones.'; end if;
  m := krabor_usar_codigo(p_codigo, v_i);
  return krabor_perfil(m.mundo);
end $$;

/* Base nueva: la primera persona que entra al grupo lo administra. Antes lo daba el código de D&D. */
create or replace function public.piedra_al_primer_integrante() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from piedra_integrantes) then new.admin := true; end if;
  return new;
end $$;
create or replace trigger piedra_primero before insert on public.piedra_integrantes for each row execute function public.piedra_al_primer_integrante();

create or replace function public.krabor_dispositivo(p_token text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform piedra_yo(); perform krabor_yo_en(null);
  delete from krabor_dispositivos where uid = auth.uid();
  insert into krabor_dispositivos (token, uid) values (p_token, auth.uid()) on conflict (token) do update set uid = excluded.uid;
end $$;

/* Sacar a alguien del grupo no lo saca de los mundos a los que ya entró con Dragones. */
create or replace function public.piedra_integrante_quitar(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo_admin();
begin
  if p_id = yo.id then raise exception 'No podés sacarte a vos.'; end if;
  if exists (select 1 from krabor_participantes p join krabor_miembros m on m.id = p.miembro and m.es_dm join krabor_mundos w on w.id = p.mundo and w.archivado is null
      where p.integrante = p_id and not exists (select 1 from krabor_participantes o join krabor_miembros x on x.id = o.miembro and x.es_dm where o.mundo = p.mundo and o.integrante <> p_id)
        and not exists (select 1 from dragones_accesos a join krabor_miembros x on x.id = a.miembro and x.es_dm where a.mundo = p.mundo)) then
    raise exception 'Es quien dirige un mundo activo, y se quedaría sin DM. Antes hay que archivar ese mundo.';
  end if;
  delete from krabor_consultas where integrante = p_id and miembro is null;
  update krabor_consultas set vigente = false where integrante = p_id and miembro not in (select miembro from dragones_accesos);
  delete from krabor_miembros where manual and id in (select miembro from krabor_participantes where integrante = p_id) and id not in (select miembro from dragones_accesos);
  delete from piedra_integrantes where id = p_id;
end $$;

/*
 * De las versiones 3.x: da, cambia o quita el acceso de una persona del grupo a un mundo. Solo su DM.
 * p_miembro null = sacarla de p_mundo, también de Dragones. Si estaba sumada a mano, el usuario de Foundry se queda con sus respuestas y sus preguntas.
 */
create or replace function public.piedra_vincular(p_id uuid, p_miembro text, p_mundo uuid default null) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare dm krabor_miembros := krabor_yo_en(null); yo piedra_integrantes := piedra_yo(); v krabor_miembros; v_antes krabor_miembros;
begin
  if p_miembro is not null then
    select x.* into v from krabor_miembros x join krabor_mios() p on p.mundo = x.mundo where x.id = p_miembro and not x.manual and (p_mundo is null or x.mundo = p_mundo);
    if v.id is null then
      if not dm.es_dm then raise exception 'Solo el DM puede hacer eso.'; end if;
      raise exception 'Ese jugador ya no existe.';
    end if;
  end if;
  dm := krabor_dm_en(coalesce(v.mundo, p_mundo));
  if not exists (select 1 from piedra_integrantes where id = p_id) then raise exception 'Esa persona ya no está en el grupo.'; end if;
  if p_id = yo.id then
    -- El DM de un mundo creado en la app se puede emparejar con su usuario de Foundry, si es DM y no es de nadie
    if not (dm.manual and coalesce(v.es_dm, false)) or exists (select 1 from krabor_participantes where miembro = v.id) or exists (select 1 from dragones_accesos where miembro = v.id) then
      raise exception 'Tu propio acceso de DM no se puede cambiar.';
    end if;
  elsif v.id = dm.id then raise exception 'Ese usuario es el tuyo.';
  end if;
  if v.id is not null then perform krabor_ligar(p_id, v.id); return; end if;
  select x.* into v_antes from krabor_miembros x join krabor_participantes p on p.miembro = x.id where p.integrante = p_id and p.mundo = dm.mundo;
  if v_antes.id is null then return; end if;
  perform krabor_soltar(v_antes.id);
  delete from krabor_miembros where id = v_antes.id and manual;
end $$;

-- ---------- Dragones: entrar, mi cuenta y la mesa ----------

create or replace function public.dragones_perfil() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v uuid := dragones_yo(); v_mundos jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'nombre', w.nombre, 'sistema_nombre', w.sistema_nombre, 'archivado', w.archivado is not null,
      'conectado', w.foundry_nombre is not null, 'miembro', m.id, 'soy', coalesce(m.apodo, m.nombre), 'es_dm', m.es_dm) order by w.archivado is not null, not w.principal, w.creado, w.id), '[]')
    into v_mundos from dragones_accesos a join krabor_miembros m on m.id = a.miembro join krabor_mundos w on w.id = a.mundo where a.uid = v;
  return jsonb_build_object('id', v, 'nombre', coalesce(v_mundos->0->>'soy', ''), 'admin', dragones_es_admin(),
    'crea', exists (select 1 from jsonb_array_elements(v_mundos) x where (x->>'es_dm')::boolean), 'mundos', v_mundos);
end $$;

/* Entrar con el código que da el DM, o sumar un mundo más. El código abre ESE jugador en ESE mundo, y nada más: ni otros mundos de esa persona ni La Piedra. */
create or replace function public.dragones_entrar(p_codigo text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m krabor_miembros; v_antes krabor_miembros;
begin
  if auth.uid() is null then raise exception 'Falta iniciar sesión.'; end if;
  update krabor_miembros set codigo = null where codigo = upper(regexp_replace(coalesce(p_codigo, ''), '[^0-9A-Za-z]', '', 'g')) returning * into m;
  if m.id is null then raise exception 'Ese código no existe o ya se usó. Pedile otro al DM.' using hint = 'sin_codigo'; end if;
  insert into dragones_sesiones (uid) values (auth.uid()) on conflict do nothing;
  select x.* into v_antes from dragones_accesos a join krabor_miembros x on x.id = a.miembro where a.uid = auth.uid() and a.mundo = m.mundo;
  if v_antes.id = m.id then return dragones_perfil(); end if;
  if v_antes.es_dm and not m.es_dm then raise exception 'Ese código es para un jugador, y vos sos el DM de ese mundo.'; end if;   -- con el error, el código no se gasta
  if v_antes.manual and not m.manual then perform krabor_juntar(v_antes.id, m.id);   -- se empareja solo: se lleva lo suyo
  else insert into dragones_accesos (uid, mundo, miembro) values (auth.uid(), m.mundo, m.id) on conflict (uid, mundo) do update set miembro = excluded.miembro, creado = now();
  end if;
  return dragones_perfil();
end $$;

create or replace function public.dragones_salir() returns void
language sql security definer set search_path = public, pg_temp as $$ delete from dragones_sesiones where uid = auth.uid() $$;

/* Cómo me ven los demás en ese mundo. Solo desde Dragones. */
create or replace function public.dragones_nombre(p_mundo uuid, p_nombre text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare m krabor_miembros; v text := left(regexp_replace(piedra_necesita(p_nombre, 'tu nombre'), '\s+', ' ', 'g'), 60);
begin
  perform dragones_yo();
  m := krabor_yo_en(p_mundo);
  if exists (select 1 from krabor_miembros x where x.mundo = m.mundo and x.id <> m.id and krabor_norm(v) in (krabor_norm(x.nombre), krabor_norm(x.apodo))) then
    raise exception 'Ya hay alguien que se llama % en ese mundo.', v;
  end if;
  update krabor_miembros set apodo = case when not manual and v <> nombre then v end, nombre = case when manual then v else nombre end where id = m.id;
end $$;

/* Suma a alguien a mano y devuelve su código. p_dirige: con los mismos permisos que el DM (y así puede crear sus propios mundos). */
create or replace function public.dragones_jugador_sumar(p_mundo uuid, p_nombre text, p_dirige boolean default false) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare dm krabor_miembros; v_nombre text := left(regexp_replace(piedra_necesita(p_nombre, 'el nombre'), '\s+', ' ', 'g'), 60); v_id text; v_codigo text := krabor_codigo();
begin
  perform dragones_yo();
  dm := krabor_dm_en(p_mundo);
  perform 1 from krabor_mundos where id = dm.mundo for update;
  if (select count(*) from krabor_miembros where mundo = dm.mundo) >= 60 then raise exception 'Este mundo ya tiene demasiada gente.'; end if;
  if exists (select 1 from krabor_miembros x where x.mundo = dm.mundo and krabor_norm(v_nombre) in (krabor_norm(x.nombre), krabor_norm(x.apodo))) then
    raise exception 'Ya hay alguien que se llama % en este mundo. Si es la misma persona, mandale un código desde su nombre.', v_nombre;
  end if;
  v_id := dm.mundo || ':mano-' || gen_random_uuid();
  insert into krabor_miembros (id, nombre, es_dm, mundo, manual, codigo) values (v_id, v_nombre, coalesce(p_dirige, false), dm.mundo, true, v_codigo);
  return jsonb_build_object('id', v_id, 'codigo', v_codigo);
end $$;

/* Un jugador de un mundo que dirijo. */
create or replace function public.dragones_jugador_mio(p_miembro text) returns public.krabor_miembros
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m krabor_miembros;
begin
  perform dragones_yo();
  select x.* into m from krabor_miembros x join krabor_mios() p on p.mundo = x.mundo where x.id = p_miembro;
  if m.id is null then raise exception 'Ese jugador ya no existe.'; end if;
  perform krabor_dm_en(m.mundo);
  return m;
end $$;

/* Saca a alguien del mundo, en todos sus dispositivos. Si venía de Foundry, el jugador queda libre para otra persona. */
create or replace function public.dragones_jugador_sacar(p_miembro text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare m krabor_miembros := dragones_jugador_mio(p_miembro);
begin
  if m.id = (krabor_dm_en(m.mundo)).id then raise exception 'No podés sacarte a vos.'; end if;
  perform krabor_soltar(m.id);
  update krabor_miembros set codigo = null, apodo = null where id = m.id;
  delete from krabor_miembros where id = m.id and manual;
end $$;

/* El sumado a mano es este usuario de Foundry: pasa con sus respuestas y sus preguntas. */
create or replace function public.dragones_emparejar(p_manual text, p_foundry text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare a krabor_miembros := dragones_jugador_mio(p_manual); b krabor_miembros := dragones_jugador_mio(p_foundry); yo krabor_miembros := krabor_dm_en(a.mundo);
begin
  if a.mundo <> b.mundo or not a.manual or b.manual then raise exception 'Ese jugador ya no existe.'; end if;
  if b.id = yo.id then raise exception 'Ese usuario es el tuyo.'; end if;
  if a.id = yo.id and not b.es_dm then raise exception 'Tu propio acceso de DM no se puede cambiar.'; end if;
  if exists (select 1 from dragones_accesos where miembro = b.id) or (a.id = yo.id and exists (select 1 from krabor_participantes where miembro = b.id)) then
    raise exception 'Ese usuario de Foundry ya lo usa alguien.';
  end if;
  perform krabor_juntar(a.id, b.id);
end $$;

/*
 * Solo desde el SQL Editor: los códigos de quienes dirigen y todavía no entraron a Dragones. Con true, los de todos los que dirigen
 * (por ejemplo, si el DM perdió el celular). Crea los que falten; un código sin usar no cambia.
 */
create or replace function public.dragones_al_codigos_dm(p_todos boolean default false) returns table ("Mundo" text, "Quién dirige" text, "Código para entrar a Dragones" text)
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v text[];
begin
  select array_agg(m.id) into v from krabor_miembros m join krabor_mundos w on w.id = m.mundo where m.es_dm and w.archivado is null
    and (p_todos or not exists (select 1 from dragones_accesos a join krabor_miembros x on x.id = a.miembro and x.es_dm where a.mundo = m.mundo))
    -- Si alguien ya dirige desde La Piedra es esa persona; los otros usuarios DM de Foundry no hacen falta
    and (p_todos or exists (select 1 from krabor_participantes p where p.miembro = m.id)
      or not exists (select 1 from krabor_participantes p join krabor_miembros x on x.id = p.miembro and x.es_dm where p.mundo = m.mundo));
  update krabor_miembros set codigo = krabor_codigo() where id = any (v) and codigo is null;
  return query select w.nombre, coalesce(i.nombre, m.apodo, m.nombre), substr(m.codigo, 1, 4) || '-' || substr(m.codigo, 5, 4) || '-' || substr(m.codigo, 9)
    from krabor_miembros m join krabor_mundos w on w.id = m.mundo left join krabor_participantes p on p.miembro = m.id left join piedra_integrantes i on i.id = p.integrante
    where m.id = any (v) order by not w.principal, w.creado, m.nombre;
end $$;

-- ---------- Avisos ----------
-- Cada uno llega una sola vez: a Dragones si ese jugador ya entró ahí; si no, a La Piedra 3.x, como hasta ahora. La Piedra 4 no muestra los de D&D.

create or replace function public.krabor_avisar(p_mundo uuid, p_miembros text[], p_titulo text, p_texto text, p_fecha timestamptz, p_ref uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into dragones_avisos (mundo, miembro, titulo, texto, fecha, ref)
    select p_mundo, m.id, p_titulo, p_texto, p_fecha, p_ref from krabor_miembros m where m.mundo = p_mundo and m.id = any (p_miembros)
      and exists (select 1 from dragones_accesos a where a.miembro = m.id);
  insert into piedra_avisos (para, titulo, texto, fecha, donde, ref, mundo)
    select p.integrante, p_titulo, p_texto, p_fecha, 'dnd', p_ref, p_mundo from krabor_participantes p where p.mundo = p_mundo and p.miembro = any (p_miembros)
      and not exists (select 1 from dragones_accesos a where a.miembro = p.miembro);
  delete from dragones_avisos where creado < now() - interval '30 days';
end $$;

create or replace function public.piedra_al_cambiar_reunion() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_mundo text; v_titulo text; v_texto text := '¿Podés venir? Tocá para responder.';
begin
  select nombre into v_mundo from krabor_mundos where id = new.mundo;
  if tg_op = 'INSERT' then v_titulo := v_mundo || ': ' || new.titulo;
  elsif new.cancelada and not old.cancelada then v_titulo := v_mundo || ': reunión cancelada'; v_texto := new.titulo;
  elsif not new.cancelada and (old.cancelada or new.fecha <> old.fecha or new.lugar <> old.lugar) then v_titulo := v_mundo || ': cambió ' || new.titulo;
  else return new; end if;
  perform krabor_avisar(new.mundo, array(select id from krabor_miembros where mundo = new.mundo and id not in (select miembro from krabor_mios())), v_titulo, v_texto, new.fecha, new.id);
  return new;
end $$;

create or replace function public.piedra_al_responder() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_que text := case new.respuesta when 'si' then ' va' when 'no' then ' no puede ir' else ' quizás vaya' end; r record;
begin
  if tg_op = 'UPDATE' then if new.respuesta = old.respuesta then return new; end if; end if;
  if tg_table_name = 'piedra_asistencias' then
    insert into piedra_avisos (para, titulo, texto, fecha, donde, ref)
      select j.creador, i.nombre || v_que, j.titulo, j.fecha, 'grupo', j.id from piedra_juntadas j, piedra_integrantes i
      where j.id = new.juntada and i.id = new.integrante and j.creador is not null and j.creador <> i.id;
  else
    select x.*, w.nombre as en, coalesce(m.apodo, case when m.manual or exists (select 1 from dragones_accesos where miembro = m.id) then m.nombre end, i.nombre, m.nombre) as quien into r
      from krabor_reuniones x join krabor_mundos w on w.id = x.mundo join krabor_miembros m on m.id = new.miembro
        left join krabor_participantes p on p.miembro = m.id left join piedra_integrantes i on i.id = p.integrante where x.id = new.reunion;
    perform krabor_avisar(r.mundo, array(select id from krabor_miembros where mundo = r.mundo and es_dm and id <> new.miembro), r.quien || v_que, r.en || ': ' || r.titulo, r.fecha, r.id);
  end if;
  return new;
end $$;

/* Igual que piedra_avisos_nuevos. Lo anterior a que este dispositivo entrara a ese mundo no cuenta. */
create or replace function public.dragones_avisos_nuevos(p_desde bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v uuid := dragones_yo();
begin
  return jsonb_build_object('ultimo', (select coalesce(max(n.id), 0) from dragones_avisos n join dragones_accesos a on a.uid = v and a.miembro = n.miembro),
    'avisos', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from (
      select n.id, n.titulo, n.texto, n.fecha, n.donde, n.ref, n.mundo from dragones_avisos n join dragones_accesos a on a.uid = v and a.miembro = n.miembro and n.creado >= a.creado
      where n.id > p_desde order by n.id desc limit 10) x));
end $$;

-- ---------- Avisos con la app cerrada (web) ----------
-- Dragones usa las mismas claves y la misma función piedra-push, que no hay que volver a publicar.

/* Solo los servicios de avisos de Apple, Google, Mozilla y Microsoft: así nadie usa la función para llamar a otra dirección */
create or replace function public.piedra_al_revisar_direccion(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql immutable set search_path = pg_catalog as $$
begin
  if coalesce(length(p_endpoint), 0) not between 20 and 1000
    or p_endpoint !~ '^https://(([a-z0-9-]+\.)+push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)+notify\.windows\.com)/[A-Za-z0-9/_.~:%?&=+-]+$'
    or coalesce(p_p256dh, '') !~ '^B[A-Za-z0-9_-]{86}$' or coalesce(p_auth, '') !~ '^[A-Za-z0-9_-]{22}$' then
    raise exception 'Este navegador no se puede suscribir a los avisos.';
  end if;
end $$;

/* p_sin_dnd: lo manda La Piedra 4. Las anteriores no lo mandan y siguen recibiendo los de D&D. */
create or replace function public.piedra_push_guardar(p_endpoint text, p_p256dh text, p_auth text, p_sin_dnd boolean default false) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo();
begin
  perform piedra_al_revisar_direccion(p_endpoint, p_p256dh, p_auth);
  perform 1 from piedra_integrantes where id = yo.id for update;   -- de a uno por persona, para que el tope valga
  delete from piedra_push_suscripciones where (uid = auth.uid()) <> (endpoint = p_endpoint);   -- la anterior de este dispositivo
  insert into piedra_push_suscripciones (uid, endpoint, p256dh, auth, sin_dnd) values (auth.uid(), p_endpoint, p_p256dh, p_auth, coalesce(p_sin_dnd, false))
    on conflict (uid) do update set p256dh = excluded.p256dh, auth = excluded.auth, sin_dnd = excluded.sin_dnd, visto = now();
  -- Hasta 5 dispositivos por persona: se va el que hace más que no abre la app
  delete from piedra_push_suscripciones where id in (select p.id from piedra_push_suscripciones p join piedra_sesiones s on s.uid = p.uid
    where s.integrante = yo.id order by p.uid = auth.uid() desc, p.visto desc offset 5);
end $$;

create or replace function public.dragones_push_estado() returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform dragones_yo();
  update piedra_push_config set llamado = now() where id = 1 and coalesce(llamado, '-infinity') < now() - interval '1 minute'
    and (publica is null or exists (select 1 from dragones_push_envios where proximo < now() - interval '15 seconds'));
  if found then perform piedra_al_llamar_push(); end if;
  return (select jsonb_build_object('llave', publica) from piedra_push_config where id = 1);
end $$;

create or replace function public.dragones_push_guardar(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform dragones_yo();
  perform piedra_al_revisar_direccion(p_endpoint, p_p256dh, p_auth);
  delete from dragones_push_suscripciones where (uid = auth.uid()) <> (endpoint = p_endpoint);
  insert into dragones_push_suscripciones (uid, endpoint, p256dh, auth) values (auth.uid(), p_endpoint, p_p256dh, p_auth)
    on conflict (uid) do update set p256dh = excluded.p256dh, auth = excluded.auth, visto = now();
end $$;

create or replace function public.dragones_push_borrar() returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform dragones_yo();
  delete from dragones_push_suscripciones where uid = auth.uid();
end $$;

create or replace function public.dragones_push_probar() returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare m krabor_miembros; v_titulo text := 'Aviso de prueba';
begin
  perform dragones_yo();
  m := krabor_yo_en(null);
  perform 1 from krabor_miembros where id = m.id for update;
  if exists (select 1 from dragones_avisos where miembro = m.id and titulo = v_titulo and creado > now() - interval '30 seconds') then
    raise exception 'Ya te mandamos uno. Esperá un ratito.';
  end if;
  insert into dragones_avisos (mundo, miembro, titulo, texto, donde, ref) values (m.mundo, m.id, v_titulo, 'Si ves esto, los avisos andan.', 'mensaje', gen_random_uuid());
end $$;

/* Los de D&D no se le mandan a una suscripción de La Piedra 4. Un problema acá NUNCA impide guardar la juntada. */
create or replace function public.piedra_al_encolar_push() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into piedra_push_envios (aviso, suscripcion)
    select n.id, p.id from nuevos n join piedra_sesiones s on s.integrante = n.para join piedra_push_suscripciones p on p.uid = s.uid where n.donde <> 'dnd' or not p.sin_dnd;
  if found then perform piedra_al_llamar_push(); end if;   -- si nadie tiene los avisos activados, no se llama
  return null;
exception when others then
  raise warning 'No se pudieron encolar los avisos web: %', sqlerrm;
  return null;
end $$;

create or replace function public.dragones_al_encolar_push() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into dragones_push_envios (aviso, suscripcion)
    select n.id, p.id from nuevos n join dragones_accesos a on a.miembro = n.miembro join dragones_push_suscripciones p on p.uid = a.uid;
  if found then perform piedra_al_llamar_push(); end if;
  return null;
exception when others then
  raise warning 'No se pudieron encolar los avisos web de Dragones: %', sqlerrm;
  return null;
end $$;
create or replace trigger dragones_empujar after insert on public.dragones_avisos
  referencing new table as nuevos for each statement execute function public.dragones_al_encolar_push();

/* Igual que en el archivo 6, más la cola de Dragones. Para la función piedra-push es una sola lista. */
create or replace function public.piedra_al_reclamar_push(p_secreto text) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare c piedra_push_config; v jsonb; d jsonb;
begin
  select * into c from piedra_push_config where id = 1;
  if p_secreto is null or p_secreto is distinct from c.secreto then raise exception 'El secreto no coincide.' using hint = 'secreto'; end if;
  -- Se descarta lo viejo y lo que esa persona ya no tiene que ver: cambió quién usa el dispositivo, dejó ese mundo o pasó a La Piedra 4
  delete from piedra_push_envios e using piedra_avisos a, piedra_push_suscripciones p, piedra_sesiones s
    where a.id = e.aviso and p.id = e.suscripcion and s.uid = p.uid
      and (a.creado < now() - interval '12 hours' or a.para <> s.integrante
        or (a.donde = 'dnd' and (p.sin_dnd or not exists (select 1 from krabor_participantes k where k.integrante = s.integrante and k.mundo = a.mundo))));
  delete from dragones_push_envios e using dragones_avisos a, dragones_push_suscripciones p
    where a.id = e.aviso and p.id = e.suscripcion and (a.creado < now() - interval '12 hours'
      or not exists (select 1 from dragones_accesos k where k.uid = p.uid and k.miembro = a.miembro));
  with libres as (select id from piedra_push_envios where proximo <= now() order by id limit 100 for update skip locked),
    tomados as (update piedra_push_envios e set intentos = e.intentos + 1, proximo = now() + interval '150 seconds' from libres where e.id = libres.id
      returning e.id, e.aviso, e.suscripcion)
  select jsonb_agg(jsonb_build_object('id', t.id, 'endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth,
      'aviso', jsonb_build_object('id', a.id, 'titulo', a.titulo, 'texto', a.texto, 'fecha', a.fecha, 'donde', a.donde, 'ref', a.ref)
        || case when a.mundo is null then '{}' else jsonb_build_object('mundo', a.mundo) end) order by t.id)
    into v from tomados t join piedra_avisos a on a.id = t.aviso join piedra_push_suscripciones p on p.id = t.suscripcion;
  with libres as (select id from dragones_push_envios where proximo <= now() order by id limit 100 for update skip locked),
    tomados as (update dragones_push_envios e set intentos = e.intentos + 1, proximo = now() + interval '150 seconds' from libres where e.id = libres.id
      returning e.id, e.aviso, e.suscripcion)
  select jsonb_agg(jsonb_build_object('id', t.id, 'endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth,
      'aviso', jsonb_build_object('id', a.id, 'titulo', a.titulo, 'texto', a.texto, 'fecha', a.fecha, 'donde', a.donde, 'ref', a.ref, 'mundo', a.mundo)) order by t.id)
    into d from tomados t join dragones_avisos a on a.id = t.aviso join dragones_push_suscripciones p on p.id = t.suscripcion;
  return jsonb_build_object('envios', coalesce(v, '[]') || coalesce(d, '[]'), 'publica', c.publica, 'privada', c.privada);
end $$;

/* Igual que en el archivo 5, para las dos colas. */
create or replace function public.piedra_al_terminar_push(p_resultados jsonb, p_error text) returns int
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  delete from piedra_push_suscripciones where id in (select e.suscripcion from jsonb_to_recordset(p_resultados) r(id bigint, como text)
    join piedra_push_envios e on e.id = r.id where r.como = 'baja');
  delete from dragones_push_suscripciones where id in (select e.suscripcion from jsonb_to_recordset(p_resultados) r(id bigint, como text)
    join dragones_push_envios e on e.id = r.id where r.como = 'baja');
  delete from piedra_push_envios e using jsonb_to_recordset(p_resultados) r(id bigint, como text) where e.id = r.id and (r.como in ('ok', 'no') or e.intentos >= 4);
  delete from dragones_push_envios e using jsonb_to_recordset(p_resultados) r(id bigint, como text) where e.id = r.id and (r.como in ('ok', 'no') or e.intentos >= 4);
  update piedra_push_envios e set proximo = now() + make_interval(secs => least(greatest(coalesce(r.espera, 0), 5 * 4 ^ (e.intentos - 1)), 3600))
    from jsonb_to_recordset(p_resultados) r(id bigint, como text, espera int) where e.id = r.id and r.como = 'despues';
  update dragones_push_envios e set proximo = now() + make_interval(secs => least(greatest(coalesce(r.espera, 0), 5 * 4 ^ (e.intentos - 1)), 3600))
    from jsonb_to_recordset(p_resultados) r(id bigint, como text, espera int) where e.id = r.id and r.como = 'despues';
  if p_error is not null then   -- queda en el registro de errores de la app, sin nombres ni direcciones
    insert into piedra_errores as x (uid, origen, mensaje, version) values ('00000000-0000-0000-0000-000000000000', 'avisos web', left(p_error, 300), 'piedra-push')
      on conflict (uid, origen, mensaje, version) do update set veces = least(x.veces, 999998) + 1, ultimo = clock_timestamp();
  end if;
  return (select greatest(ceil(extract(epoch from min(x.proximo) - now())), 0)::int from (select proximo from piedra_push_envios union all select proximo from dragones_push_envios) x);
end $$;

-- ---------- Registro de errores: cada app el suyo ----------

create or replace function public.piedra_al_anotar_error(p_app text, p_origen text, p_mensaje text, p_detalle text, p_version text) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null or trim(coalesce(p_mensaje, '')) = '' then return; end if;
  insert into piedra_errores as e (uid, integrante, app, origen, mensaje, detalle, version)
    values (auth.uid(), piedra_quien(), p_app, coalesce(nullif(left(trim(p_origen), 40), ''), 'app'), left(trim(p_mensaje), 300),
      left(coalesce(p_detalle, ''), 2000), left(coalesce(p_version, ''), 40))
    on conflict (uid, origen, mensaje, version) do update
      set veces = least(e.veces, 999998) + 1, ultimo = clock_timestamp(), detalle = excluded.detalle, integrante = coalesce(excluded.integrante, e.integrante);
  -- Para que no se llene: 30 días, 50 por celular y, en cada app, 100 entre todos los que no entraron y 1000 en total
  delete from piedra_errores where ultimo < now() - interval '30 days';
  delete from piedra_errores where id in (select id from piedra_errores where uid = auth.uid() order by ultimo desc, id desc offset 50);
  delete from piedra_errores where id in (select id from piedra_errores where app = p_app and integrante is null and uid not in (select uid from dragones_sesiones) order by ultimo desc, id desc offset 100);
  delete from piedra_errores where id in (select id from piedra_errores where app = p_app order by ultimo desc, id desc offset 1000);
exception when others then null;
end $$;

/* La usan La Piedra y el Oráculo. El Oráculo no sabe de qué app le hablan: lo dice la sesión. */
create or replace function public.piedra_error_anotar(p_origen text, p_mensaje text, p_detalle text, p_version text) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform piedra_al_anotar_error(case when piedra_quien() is null and exists (select 1 from dragones_sesiones where uid = auth.uid()) then 'dragones' else 'piedra' end, p_origen, p_mensaje, p_detalle, p_version);
exception when others then null;
end $$;
create or replace function public.dragones_error_anotar(p_origen text, p_mensaje text, p_detalle text, p_version text) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform piedra_al_anotar_error('dragones', p_origen, p_mensaje, p_detalle, p_version);
exception when others then null;
end $$;

create or replace function public.piedra_errores_lista() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform piedra_yo_admin();
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.ultimo desc, x.id desc), '[]') from (
    select e.id, e.creado, e.ultimo, i.nombre, e.origen, e.mensaje, e.detalle, e.version, e.veces
    from piedra_errores e left join piedra_integrantes i on i.id = e.integrante where e.app = 'piedra' order by e.ultimo desc, e.id desc limit 200) x);
end $$;
create or replace function public.dragones_errores_lista() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform dragones_yo();
  if not dragones_es_admin() then raise exception 'Solo quien dirige el mundo principal puede ver eso.'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.ultimo desc, x.id desc), '[]') from (
    select e.id, e.creado, e.ultimo, (select coalesce(m.apodo, m.nombre) from dragones_accesos a join krabor_miembros m on m.id = a.miembro where a.uid = e.uid order by a.creado limit 1) as nombre,
      e.origen, e.mensaje, e.detalle, e.version, e.veces
    from piedra_errores e where e.app = 'dragones' order by e.ultimo desc, e.id desc limit 200) x);
end $$;

create function public.piedra_errores_borrar() returns boolean
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform piedra_yo_admin();
  delete from piedra_errores where app = 'piedra';
  return true;
end $$;
create or replace function public.dragones_errores_borrar() returns boolean
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform dragones_yo();
  if not dragones_es_admin() then raise exception 'Solo quien dirige el mundo principal puede hacer eso.'; end if;
  delete from piedra_errores where app = 'dragones';
  return true;
end $$;

-- ---------- Permisos: nadie puede llamar nada, salvo lo que se habilita acá ----------

do $$ declare f record; begin
  for f in select p.oid::regprocedure as firma, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
    and (p.proname like 'krabor\_%' or p.proname like 'dragones\_%' or p.proname in ('piedra_al_cambiar_nombre', 'piedra_al_cambiar_reunion', 'piedra_al_responder', 'piedra_al_primer_integrante',
      'piedra_al_encolar_push', 'piedra_al_reclamar_push', 'piedra_al_terminar_push', 'piedra_al_revisar_direccion', 'piedra_al_anotar_error', 'piedra_dnd_entrar', 'piedra_integrante_quitar',
      'piedra_vincular', 'piedra_push_guardar', 'piedra_error_anotar', 'piedra_errores_lista', 'piedra_errores_borrar')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.firma);
    if f.proname in ('krabor_sync') then execute format('grant execute on function %s to anon, authenticated', f.firma);
    elsif f.proname in ('krabor_perfil', 'krabor_unirse', 'krabor_salir', 'krabor_dispositivo', 'krabor_miembros_lista', 'krabor_invitar', 'krabor_fichas_lista',
      'krabor_wiki_lista', 'krabor_wiki_leer', 'krabor_wiki_buscar', 'krabor_reuniones_lista', 'krabor_reunion_guardar', 'krabor_reunion_cancelar', 'krabor_asistir', 'krabor_aviso',
      'krabor_consulta_nueva', 'krabor_consulta_responder', 'krabor_consultas_lista', 'krabor_mundos_lista', 'krabor_mundo_guardar', 'krabor_mundo_archivar',
      'krabor_mundo_conexion', 'krabor_mundo_clave_cambiar', 'krabor_jugador_sumar', 'piedra_dnd_entrar', 'piedra_integrante_quitar', 'piedra_vincular', 'piedra_push_guardar',
      'piedra_error_anotar', 'piedra_errores_lista', 'piedra_errores_borrar',
      'dragones_perfil', 'dragones_entrar', 'dragones_salir', 'dragones_nombre', 'dragones_jugador_sumar', 'dragones_jugador_sacar', 'dragones_emparejar', 'dragones_avisos_nuevos',
      'dragones_push_estado', 'dragones_push_guardar', 'dragones_push_borrar', 'dragones_push_probar', 'dragones_error_anotar', 'dragones_errores_lista', 'dragones_errores_borrar') then
      execute format('grant execute on function %s to authenticated', f.firma);
    end if;
    if f.proname in ('piedra_al_reclamar_push', 'piedra_al_terminar_push') then execute format('grant execute on function %s to service_role', f.firma); end if;
  end loop;
end $$;

commit;

notify pgrst, 'reload schema';
-- Con estos códigos entra a Dragones quien dirige. Si no sale ninguno, ya entraron (o el mundo todavía no se conectó con Foundry: el módulo muestra el código después de la primera subida).
select * from public.dragones_al_codigos_dm();
