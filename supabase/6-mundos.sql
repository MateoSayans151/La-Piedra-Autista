-- La Piedra Autista, versión 3.3: varios mundos en la pestaña D&D.
-- Correr DESPUÉS de 5-avisos-web.sql, en Supabase → SQL Editor → Run. Se puede repetir sin perder datos.
-- Se hace todo o nada: si algo falla, la base queda como estaba.
--
-- Lo que ya había pasa al primer mundo («principal») con su nombre, su clave, sus códigos, su gente y sus reuniones.
-- Después de este archivo no hay que volver a correr los anteriores: ellos mismos avisan y se frenan.
--
-- La regla de siempre, ahora por mundo: nadie recibe algo que no puede ver en el Foundry de ESE mundo.
-- Los permisos se deciden en dos lugares, nada más: krabor_yo_en (quién soy en un mundo) y krabor_ver_wiki (qué páginas veo).
-- Las versiones viejas de la app, del Oráculo y del módulo siguen andando: si no dicen de qué mundo hablan,
-- es el más antiguo en que participa la persona (los archivados quedan para el final).

begin;

do $$ begin
  if to_regclass('public.piedra_push_config') is null then
    raise exception 'Antes de este archivo hay que correr los anteriores, en orden: 1, 2, 3, 4 y 5.';
  end if;
  -- Control: con 7-dragones.sql ya instalado, este archivo volvería a mezclar las dos apps
  if to_regclass('public.dragones_accesos') is not null then
    raise exception 'No hace falta correr este archivo: la base ya está en una versión más nueva (7-dragones.sql). No se cambió nada.';
  end if;
end $$;

-- ---------- Tablas ----------

create table if not exists public.krabor_mundos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  descripcion text not null default '',
  sistema text not null default 'dnd5e',            -- como lo llama Foundry. Los mundos del mismo sistema comparten el reglamento
  sistema_nombre text not null default 'D&D 5e',    -- como se muestra
  clave text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),   -- la usa el módulo de Foundry para subir ESTE mundo
  principal boolean not null default false,         -- el primero: sus ids son los de Foundry tal cual, y el código de su DM da la administración del grupo
  foundry text,                                     -- id del mundo en Foundry (null = sin conectar, o conectado con un módulo viejo)
  foundry_nombre text,                              -- último nombre que mandó Foundry
  creado timestamptz not null default now(),
  sincronizado timestamptz,
  archivado timestamptz                             -- null = activo
);
create unique index if not exists krabor_mundos_principal on public.krabor_mundos (principal) where principal;

alter table public.krabor_miembros add column if not exists mundo uuid references public.krabor_mundos(id) on delete cascade;
alter table public.krabor_miembros add column if not exists manual boolean not null default false;   -- lo sumó el DM en la app: no viene de Foundry
alter table public.krabor_fichas add column if not exists mundo uuid references public.krabor_mundos(id) on delete cascade;
alter table public.krabor_wiki add column if not exists mundo uuid references public.krabor_mundos(id) on delete cascade;
alter table public.krabor_reuniones add column if not exists mundo uuid references public.krabor_mundos(id) on delete cascade;
alter table public.piedra_avisos add column if not exists mundo uuid references public.krabor_mundos(id) on delete cascade;   -- solo en los de D&D
alter table public.krabor_consultas add column if not exists integrante uuid references public.piedra_integrantes(id) on delete set null;   -- quién preguntó
alter table public.krabor_consultas alter column miembro drop not null;   -- null = Oráculo de reglas, sin mundo

create unique index if not exists krabor_miembros_mundo on public.krabor_miembros (mundo, id);
create index if not exists krabor_fichas_mundo on public.krabor_fichas (mundo);
create index if not exists krabor_wiki_mundo on public.krabor_wiki (mundo, seccion);
create index if not exists krabor_reuniones_mundo on public.krabor_reuniones (mundo, fecha);
create index if not exists krabor_consultas_integrante on public.krabor_consultas (integrante, creado);

create table if not exists public.krabor_participantes (   -- quién es cada persona en cada mundo
  integrante uuid not null references public.piedra_integrantes(id) on delete cascade,
  mundo uuid not null,
  miembro text not null unique,
  primary key (integrante, mundo),
  foreign key (mundo, miembro) references public.krabor_miembros (mundo, id) on delete cascade
);

do $$ declare t text; begin
  foreach t in array array['mundos', 'participantes'] loop
    execute format('alter table public.krabor_%s enable row level security', t);
    execute format('revoke all on public.krabor_%s from anon, authenticated', t);
  end loop;
end $$;

-- ---------- Pasar lo que había al primer mundo (una sola vez) ----------

do $$ declare v uuid; s record; v_i uuid; begin
  if exists (select 1 from krabor_mundos where principal) then return; end if;

  insert into krabor_mundos (nombre, clave, principal, foundry_nombre, sincronizado, creado)
    select a.mundo, a.clave, true, case when a.sincronizado is not null or exists (select 1 from krabor_miembros) then a.mundo end, a.sincronizado,
      least(now(), (select min(creado) from piedra_integrantes), (select min(creado) from krabor_reuniones))
    from krabor_ajustes a where a.id = 1 returning id into v;
  if v is null then raise exception 'No encontré los datos del mundo en krabor_ajustes.'; end if;

  update krabor_miembros set mundo = v where mundo is null;
  update krabor_fichas set mundo = v where mundo is null;
  update krabor_wiki set mundo = v where mundo is null;
  update krabor_reuniones set mundo = v where mundo is null;
  update piedra_avisos set mundo = v where donde = 'dnd' and mundo is null;

  -- El vínculo de cada persona
  insert into krabor_participantes (integrante, mundo, miembro) select id, v, miembro from piedra_integrantes where miembro is not null;
  -- Celulares que entraron con la primera versión y no volvieron a abrir la app: pasan al grupo, como hacía piedra_perfil
  for s in select k.uid, m.id, m.nombre, m.es_dm, p.integrante from krabor_sesiones k join krabor_miembros m on m.id = k.miembro left join piedra_sesiones p on p.uid = k.uid loop
    select integrante into v_i from krabor_participantes where miembro = s.id;
    if s.integrante is null then
      if v_i is null then
        insert into piedra_integrantes (nombre, admin) values (s.nombre, s.es_dm) returning id into v_i;
        insert into krabor_participantes values (v_i, v, s.id);
      end if;
      insert into piedra_sesiones (uid, integrante) values (s.uid, v_i);
    elsif v_i is null then
      insert into krabor_participantes values (s.integrante, v, s.id) on conflict do nothing;
    end if;
  end loop;
  update krabor_consultas c set integrante = p.integrante from krabor_participantes p where p.miembro = c.miembro and c.integrante is null;

  -- Ahora todo eso vive en un solo lugar. Las columnas viejas se van, para que nada las use por error
  alter table krabor_dispositivos drop constraint if exists krabor_dispositivos_uid_fkey;
  delete from krabor_dispositivos where uid not in (select uid from piedra_sesiones);
  alter table krabor_dispositivos add constraint krabor_dispositivos_uid_fkey foreign key (uid) references piedra_sesiones(uid) on delete cascade;
  drop table krabor_sesiones;
  alter table piedra_integrantes drop column miembro;
  alter table krabor_ajustes drop column clave, drop column mundo, drop column sincronizado;
end $$;

alter table public.krabor_miembros alter column mundo set not null;
alter table public.krabor_fichas alter column mundo set not null;
alter table public.krabor_wiki alter column mundo set not null;
alter table public.krabor_reuniones alter column mundo set not null;

-- ---------- Funciones que cambian de forma ----------
-- Hay que sacar las anteriores: si quedaran las dos, la API no sabría cuál elegir.

drop function if exists public.krabor_yo();
drop function if exists public.krabor_yo_dm();
drop function if exists public.krabor_perfil();
drop function if exists public.krabor_miembros_lista();
drop function if exists public.krabor_fichas_lista();
drop function if exists public.krabor_wiki_lista(text);
drop function if exists public.krabor_wiki_leer(text);
drop function if exists public.krabor_wiki_buscar(text, text);
drop function if exists public.krabor_reuniones_lista();
drop function if exists public.krabor_reunion_guardar(uuid, text, timestamptz, text, text);
drop function if exists public.krabor_consulta_nueva(text);
drop function if exists public.krabor_consultas_lista();
drop function if exists public.piedra_vincular(uuid, text);
drop function if exists public.piedra_permiso(uuid);
drop function if exists public.piedra_al_llamar_push();

/*
 * Tres trabas para las copias viejas de los archivos 1, 2 y 5 que hayan quedado guardadas en el SQL Editor, sin el control del principio.
 * Devuelven otro tipo que antes: al querer reemplazarlas, la base da error y no se corre nada de ese archivo.
 */
create function public.krabor_yo() returns boolean language sql immutable set search_path = pg_catalog as $$ select false $$;   -- no se usa: es solo la traba

/* Falla si quien pregunta no es p_duenio ni administra el grupo */
create function public.piedra_permiso(p_duenio uuid) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare i piedra_integrantes := piedra_yo();
begin
  if not i.admin and p_duenio is distinct from i.id then raise exception 'Solo puede cambiarlo quien lo cargó.'; end if;
  return true;
end $$;

/* Llama a la función piedra-push. No espera la respuesta y, si falla, no molesta a nadie. */
create function public.piedra_al_llamar_push() returns boolean
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare c piedra_push_config;
begin
  select * into c from piedra_push_config where id = 1;
  perform net.http_post(url := c.direccion, body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-piedra-secreto', c.secreto), timeout_milliseconds := 10000);
  return true;
exception when others then
  raise warning 'No se pudo llamar a piedra-push: %', sqlerrm;
  return false;
end $$;

-- ---------- Quién pregunta ----------

/* Quién soy en un mundo. Con null, en el más antiguo en que participo. Un mundo ajeno y uno que no existe dan el mismo error. */
create or replace function public.krabor_yo_en(p_mundo uuid) returns public.krabor_miembros
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m krabor_miembros;
begin
  select x.* into m from piedra_sesiones s join krabor_participantes p on p.integrante = s.integrante join krabor_miembros x on x.id = p.miembro
      join krabor_mundos w on w.id = p.mundo
    where s.uid = auth.uid() and (p_mundo is null or p.mundo = p_mundo)
    order by w.archivado is not null, not w.principal, w.creado, w.id limit 1;
  if m.id is null then
    raise exception '%', case when p_mundo is null then 'Este celular no está unido a la campaña.' else 'No participás en ese mundo.' end
      using errcode = 'P0001', hint = 'sin_sesion';
  end if;
  return m;
end $$;

create or replace function public.krabor_dm_en(p_mundo uuid) returns public.krabor_miembros
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m krabor_miembros := krabor_yo_en(p_mundo);
begin
  if not m.es_dm then raise exception 'Solo el DM puede hacer eso.'; end if;
  return m;
end $$;

/* Con qué mundo trabajar: el pedido, o null si es para «cualquier mundo» (alcanza con participar en alguno). */
create or replace function public.krabor_elegir(p_mundo uuid, p_general boolean) returns uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m krabor_miembros := krabor_yo_en(case when p_general then null else p_mundo end);
begin
  return case when p_general then null else m.mundo end;
end $$;

/* Puede cambiar los datos de un mundo: su DM o quien administra el grupo. Administrar no deja ver lo que hay adentro. */
create or replace function public.krabor_puede_editar(p_mundo uuid) returns public.krabor_mundos
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo(); w krabor_mundos;
begin
  if not yo.admin then perform krabor_dm_en(p_mundo); end if;
  select * into w from krabor_mundos where id = p_mundo;
  if w.id is null then raise exception 'Ese mundo no existe.'; end if;
  return w;
end $$;

/*
 * Las páginas de la wiki que puede ver quien pregunta, paradas en un mundo (o, con null, solo el reglamento de todos los sistemas que juega).
 * - Historia: la de ese mundo. El DM ve todo; un jugador, lo que ve en Foundry.
 * - Reglamento: se comparte entre los mundos del mismo sistema. Lo que en el mundo de origen ven TODOS los jugadores lo ve cualquiera que juegue
 *   ese sistema. Lo demás, solo quien lo puede ver en el mundo de origen: su DM o los jugadores elegidos.
 * - Si dos mundos subieron la misma página (igual diario y título) sale una sola: la de este mundo o, si no la tiene, la del más antiguo.
 */
create or replace function public.krabor_ver_wiki(p_mundo uuid) returns table (pagina text)
language sql stable security definer set search_path = public, pg_temp as $$
  with yo as (
    select p.mundo, m.id as miembro, m.es_dm, w.sistema from piedra_sesiones s join krabor_participantes p on p.integrante = s.integrante
      join krabor_miembros m on m.id = p.miembro join krabor_mundos w on w.id = p.mundo where s.uid = auth.uid()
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

/* Pasa lo de un jugador sumado a mano (su persona, respuestas y preguntas) a un usuario de Foundry del mismo mundo. */
create or replace function public.krabor_juntar(p_manual text, p_foundry text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from krabor_participantes where miembro = p_foundry;
  update krabor_participantes set miembro = p_foundry where miembro = p_manual;
  update krabor_asistencias a set miembro = p_foundry where a.miembro = p_manual
    and not exists (select 1 from krabor_asistencias b where b.reunion = a.reunion and b.miembro = p_foundry);
  update krabor_consultas set miembro = p_foundry where miembro = p_manual;
  delete from krabor_miembros where id = p_manual and manual;
end $$;

/* Deja a una persona como ese usuario de Foundry. Si estaba sumada a mano, se lleva lo suyo. */
create or replace function public.krabor_ligar(p_integrante uuid, p_miembro text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare m krabor_miembros; v_antes krabor_miembros;
begin
  select * into m from krabor_miembros where id = p_miembro;
  select x.* into v_antes from krabor_miembros x join krabor_participantes p on p.miembro = x.id where p.integrante = p_integrante and p.mundo = m.mundo;
  if v_antes.id = m.id then return; end if;
  if v_antes.manual then perform krabor_juntar(v_antes.id, m.id); return; end if;
  delete from krabor_participantes where miembro = m.id;
  insert into krabor_participantes (integrante, mundo, miembro) values (p_integrante, m.mundo, m.id)
    on conflict (integrante, mundo) do update set miembro = excluded.miembro;
end $$;

/* Usa un código de D&D. Suma ese mundo y no toca los demás. */
create or replace function public.krabor_usar_codigo(p_codigo text, p_integrante uuid) returns public.krabor_miembros
language plpgsql security definer set search_path = public, pg_temp as $$
declare m krabor_miembros;
begin
  update krabor_miembros set codigo = null
    where codigo = upper(regexp_replace(coalesce(p_codigo, ''), '[^0-9A-Za-z]', '', 'g')) returning * into m;
  if m.id is null then raise exception 'Ese código no existe o ya se usó. Pedile otro al DM.'; end if;
  if not m.es_dm and exists (select 1 from krabor_participantes p join krabor_miembros x on x.id = p.miembro
      where p.integrante = p_integrante and p.mundo = m.mundo and x.es_dm) then
    raise exception 'Ese código es para un jugador, y vos sos el DM de ese mundo.';
  end if;
  perform krabor_ligar(p_integrante, m.id);
  return m;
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
    raise exception 'Esa clave es de otro mundo. No se subió nada. En la app entrá al mundo que corresponde, tocá el engranaje y «Conectar con Foundry», y copiá su clave.';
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
    if v_dm_foundry is not null and v_dm_manual is not null and not exists (select 1 from krabor_participantes where miembro = v_dm_foundry) then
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
      'celulares', (select count(*) from krabor_participantes p join piedra_sesiones s on s.integrante = p.integrante where p.miembro = m.id)) order by m.es_dm desc, m.nombre), '[]')
    from krabor_miembros m where m.mundo = w.id and not m.manual));
end $$;

-- ---------- Los mundos ----------

/* Los mundos en que participo. Quien administra el grupo ve además el nombre y la descripción de los otros, para administrarlos. */
create or replace function public.krabor_mundos_lista() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'nombre', w.nombre, 'descripcion', w.descripcion, 'sistema', w.sistema, 'sistema_nombre', w.sistema_nombre,
      'archivado', w.archivado is not null, 'conectado', w.foundry_nombre is not null, 'participo', m.id is not null, 'es_dm', coalesce(m.es_dm, false), 'soy', m.nombre,
      'editable', yo.admin or coalesce(m.es_dm, false),
      'dirige', (select string_agg(i.nombre, ', ' order by i.nombre) from krabor_participantes d join krabor_miembros x on x.id = d.miembro and x.es_dm
        join piedra_integrantes i on i.id = d.integrante where d.mundo = w.id),
      'proxima', case when m.id is not null then (select jsonb_build_object('titulo', r.titulo, 'fecha', r.fecha,
          'mi_respuesta', (select a.respuesta from krabor_asistencias a where a.reunion = r.id and a.miembro = m.id))
        from krabor_reuniones r where r.mundo = w.id and not r.cancelada and r.fecha > now() - interval '6 hours' order by r.fecha limit 1) end)
    order by w.archivado is not null, m.id is null, not w.principal, w.creado, w.id), '[]')
    from krabor_mundos w left join krabor_participantes p on p.mundo = w.id and p.integrante = yo.id left join krabor_miembros m on m.id = p.miembro
    where m.id is not null or yo.admin);
end $$;

/* Crea un mundo (quien administra el grupo, que queda como su DM) o cambia sus datos (su DM o quien administra). */
create or replace function public.krabor_mundo_guardar(p_id uuid, p_nombre text, p_descripcion text, p_sistema text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  yo piedra_integrantes; w krabor_mundos; v_miembro text; v_nombre text := left(piedra_necesita(p_nombre, 'el nombre del mundo'), 80);
  v_visto text := left(piedra_necesita(p_sistema, 'el sistema de juego'), 60); v_sistema text;
begin
  v_sistema := lower(v_visto);
  if regexp_replace(krabor_norm(v_visto), '[^a-z0-9]', '', 'g') in ('dnd5e', 'dd5e', 'dyd5e', 'dnd5', 'dd5') then v_sistema := 'dnd5e'; v_visto := 'D&D 5e'; end if;
  if p_id is null then
    yo := piedra_yo_admin();
    if (select count(*) from krabor_mundos) >= 50 then raise exception 'Ya hay demasiados mundos.'; end if;
    insert into krabor_mundos (nombre, descripcion, sistema, sistema_nombre, creado) values (v_nombre, left(trim(coalesce(p_descripcion, '')), 300), v_sistema, v_visto, clock_timestamp()) returning * into w;
    v_miembro := w.id || ':mano-' || gen_random_uuid();
    insert into krabor_miembros (id, nombre, es_dm, mundo, manual) values (v_miembro, yo.nombre, true, w.id, true);
    insert into krabor_participantes (integrante, mundo, miembro) values (yo.id, w.id, v_miembro);
  else
    w := krabor_puede_editar(p_id);
    -- Conectado con Foundry, el sistema lo dice Foundry
    update krabor_mundos set nombre = v_nombre, descripcion = left(trim(coalesce(p_descripcion, '')), 300),
      sistema = case when foundry_nombre is null then v_sistema else sistema end, sistema_nombre = case when foundry_nombre is null then v_visto else sistema_nombre end where id = w.id;
  end if;
  return w.id;
end $$;

/* Archivado: sale de la lista principal y no se le pueden armar reuniones. No se borra nada. */
create or replace function public.krabor_mundo_archivar(p_id uuid, p_archivar boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare w krabor_mundos := krabor_puede_editar(p_id);
begin
  update krabor_mundos set archivado = case when p_archivar then coalesce(archivado, now()) end where id = w.id;
end $$;

/* Lo que hace falta para conectar el mundo con Foundry. Solo para su DM: con la clave se puede leer y cambiar todo el mundo. */
create or replace function public.krabor_mundo_conexion(p_mundo uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m krabor_miembros := krabor_dm_en(p_mundo);
begin
  return (select jsonb_build_object('clave', clave, 'foundry_nombre', foundry_nombre, 'sincronizado', sincronizado) from krabor_mundos where id = m.mundo);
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
  delete from krabor_miembros x where x.mundo = m.mundo and not exists (select 1 from krabor_participantes p where p.miembro = x.id);
  update krabor_miembros set manual = true, codigo = null where mundo = m.mundo;
  return v;
end $$;

create or replace function public.krabor_jugador_sumar(p_mundo uuid, p_integrante uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare m krabor_miembros := krabor_dm_en(p_mundo); v_nombre text; v_miembro text; v_mundo text;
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

/* Los sumados a mano se llaman como en el grupo */
create or replace function public.piedra_al_cambiar_nombre() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update krabor_miembros m set nombre = new.nombre from krabor_participantes p where p.integrante = new.id and m.id = p.miembro and m.manual;
  return new;
end $$;
create or replace trigger piedra_nombre after update of nombre on public.piedra_integrantes for each row execute function public.piedra_al_cambiar_nombre();

-- ---------- Lo de siempre, ahora por mundo ----------

/* Quién soy en un mundo. `mundo` es el nombre: así lo esperan las versiones anteriores. */
create or replace function public.krabor_perfil(p_mundo uuid default null, p_general boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m krabor_miembros := krabor_yo_en(case when p_general then null else p_mundo end);
begin
  if p_general then
    return jsonb_build_object('general', true, 'sistemas', (select jsonb_agg(distinct w.sistema_nombre) from krabor_participantes p join krabor_mundos w on w.id = p.mundo
      where p.integrante = (piedra_yo()).id));
  end if;
  return (select jsonb_build_object('id', m.id, 'nombre', m.nombre, 'es_dm', m.es_dm, 'mundo', w.nombre, 'mundo_id', w.id, 'sistema', w.sistema, 'sistema_nombre', w.sistema_nombre,
    'firebase', (select firebase from krabor_ajustes where id = 1), 'sincronizado', w.sincronizado) from krabor_mundos w where w.id = m.mundo);
end $$;

create or replace function public.krabor_miembros_lista(p_mundo uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare dm krabor_miembros := krabor_dm_en(p_mundo);
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'nombre', m.nombre, 'es_dm', m.es_dm, 'codigo', m.codigo, 'manual', m.manual,
      'integrante', i.id, 'persona', i.nombre, 'soy_yo', m.id = dm.id,
      'celulares', (select count(*) from piedra_sesiones s where s.integrante = i.id)) order by m.es_dm desc, m.nombre), '[]')
    from krabor_miembros m left join krabor_participantes p on p.miembro = m.id left join piedra_integrantes i on i.id = p.integrante where m.mundo = dm.mundo);
end $$;

create or replace function public.krabor_invitar(p_miembro text, p_desvincular boolean default false) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare v text := krabor_codigo(); v_mundo uuid; dm krabor_miembros := krabor_yo_en(null);
begin
  select x.mundo into v_mundo from krabor_miembros x join krabor_participantes p on p.mundo = x.mundo and p.integrante = (piedra_yo()).id where x.id = p_miembro and not x.manual;
  if v_mundo is null then raise exception 'Ese jugador ya no existe.'; end if;
  dm := krabor_dm_en(v_mundo);
  update krabor_miembros set codigo = v where id = p_miembro;
  if p_desvincular and p_miembro <> dm.id then delete from krabor_participantes where miembro = p_miembro; end if;
  return v;
end $$;

create or replace function public.krabor_fichas_lista(p_mundo uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m krabor_miembros := krabor_yo_en(p_mundo);
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'nombre', f.nombre, 'datos', f.datos, 'actualizado', f.actualizado,
      'jugadores', (select coalesce(jsonb_agg(j.nombre order by j.nombre), '[]') from krabor_miembros j where j.mundo = m.mundo and j.id = any (f.usuarios) and not j.es_dm))
    order by f.nombre), '[]') from krabor_fichas f where f.mundo = m.mundo and (m.es_dm or m.id = any (f.usuarios)));
end $$;

create or replace function public.krabor_wiki_lista(p_seccion text, p_mundo uuid default null, p_general boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v uuid := krabor_elegir(p_mundo, p_general);
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'grupo', w.grupo, 'titulo', w.titulo, 'secreto', cardinality(w.usuarios) = 0) order by w.orden, w.titulo), '[]')
    from krabor_ver_wiki(v) x join krabor_wiki w on w.id = x.pagina where w.seccion = p_seccion);
end $$;

create or replace function public.krabor_wiki_leer(p_id text, p_mundo uuid default null, p_general boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v uuid := krabor_elegir(p_mundo, p_general);
begin
  return (select jsonb_build_object('id', w.id, 'seccion', w.seccion, 'grupo', w.grupo, 'titulo', w.titulo, 'contenido', w.contenido, 'secreto', cardinality(w.usuarios) = 0)
    from krabor_ver_wiki(v) x join krabor_wiki w on w.id = x.pagina where w.id = p_id);
end $$;

-- p_ambito: 'todo', 'lore' (todo menos el reglamento) o 'reglas'
create or replace function public.krabor_wiki_buscar(p_consulta text, p_ambito text default 'todo', p_mundo uuid default null, p_general boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v uuid := krabor_elegir(p_mundo, p_general);
  q text := trim(krabor_norm(left(p_consulta, 200)));
  tq tsquery := replace(plainto_tsquery('spanish', left(p_consulta, 200))::text, ' & ', ' | ')::tsquery;
begin
  if q = '' then return '[]'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(r) - 'puntos' order by r.puntos desc, r.titulo), '[]') from (
    select w.id, w.seccion, w.grupo, w.titulo, left(w.contenido, 160) as extracto, cardinality(w.usuarios) = 0 as secreto,
      (case when krabor_norm(w.titulo) = q then 100 when position(q in krabor_norm(w.titulo)) > 0 then 40 else 0 end)
        + 10 * ts_rank(w.busqueda, tq) as puntos
    from krabor_ver_wiki(v) x join krabor_wiki w on w.id = x.pagina
    where (p_ambito = 'todo' or (p_ambito = 'reglas') = (w.seccion = 'reglas'))
      and (w.busqueda @@ tq or position(q in krabor_norm(w.titulo)) > 0)
    order by puntos desc, w.titulo limit 20) r);
end $$;

-- ---------- Reuniones ----------

create or replace function public.krabor_reuniones_lista(p_mundo uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m krabor_miembros := krabor_yo_en(p_mundo);
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'titulo', r.titulo, 'fecha', r.fecha, 'lugar', r.lugar, 'notas', r.notas,
      'cancelada', r.cancelada,
      'mi_respuesta', (select a.respuesta from krabor_asistencias a where a.reunion = r.id and a.miembro = m.id),
      'respuestas', (select coalesce(jsonb_agg(jsonb_build_object('nombre', x.nombre, 'respuesta', a.respuesta) order by x.nombre), '[]')
        from krabor_miembros x left join krabor_asistencias a on a.miembro = x.id and a.reunion = r.id
        where x.mundo = m.mundo and (a.respuesta is not null
          or exists (select 1 from krabor_participantes p join piedra_sesiones s on s.integrante = p.integrante where p.miembro = x.id))))
    order by r.fecha), '[]') from krabor_reuniones r where r.mundo = m.mundo and r.fecha > now() - interval '60 days');
end $$;

/* Una reunión de alguno de mis mundos. Si es de otro, para quien pregunta no existe. */
create or replace function public.krabor_reunion_mia(p_id uuid, p_solo_dm boolean) returns public.krabor_reuniones
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r krabor_reuniones; yo krabor_miembros := krabor_yo_en(null);
begin
  select x.* into r from krabor_reuniones x join krabor_participantes p on p.mundo = x.mundo and p.integrante = (piedra_yo()).id where x.id = p_id;
  if r.id is null then
    if p_solo_dm and not yo.es_dm then raise exception 'Solo el DM puede hacer eso.'; end if;
    raise exception 'Esa reunión ya no existe.';
  end if;
  if p_solo_dm then perform krabor_dm_en(r.mundo); end if;
  return r;
end $$;

/* p_mundo solo hace falta al crear: una que ya existe se queda en su mundo. */
create or replace function public.krabor_reunion_guardar(p_id uuid, p_titulo text, p_fecha timestamptz, p_lugar text, p_notas text, p_mundo uuid default null) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v uuid; r krabor_reuniones; v_mundo uuid;
begin
  if p_id is null then v_mundo := (krabor_dm_en(p_mundo)).mundo; else r := krabor_reunion_mia(p_id, true); v_mundo := r.mundo; end if;
  if trim(coalesce(p_titulo, '')) = '' then raise exception 'Ponele un título a la reunión.'; end if;
  if exists (select 1 from krabor_mundos where id = v_mundo and archivado is not null) then raise exception 'Este mundo está archivado. Para armar reuniones hay que desarchivarlo.'; end if;
  if p_id is null then
    insert into krabor_reuniones (titulo, fecha, lugar, notas, mundo) values (trim(p_titulo), p_fecha, coalesce(p_lugar, ''), coalesce(p_notas, ''), v_mundo)
      returning id into v;
  else
    update krabor_reuniones set titulo = trim(p_titulo), fecha = p_fecha, lugar = coalesce(p_lugar, ''), notas = coalesce(p_notas, ''),
      cancelada = false where id = p_id returning id into v;
    if r.fecha <> p_fecha then delete from krabor_asistencias where reunion = p_id; end if;   -- cambió la fecha: se pregunta de nuevo
  end if;
  return v;
end $$;

create or replace function public.krabor_reunion_cancelar(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare r krabor_reuniones := krabor_reunion_mia(p_id, true);
begin
  update krabor_reuniones set cancelada = true where id = r.id;
end $$;

create or replace function public.krabor_asistir(p_reunion uuid, p_respuesta text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare r krabor_reuniones := krabor_reunion_mia(p_reunion, false); m krabor_miembros := krabor_yo_en(r.mundo);
begin
  if r.cancelada then raise exception 'Esa reunión se canceló.'; end if;
  insert into krabor_asistencias (reunion, miembro, respuesta) values (r.id, m.id, p_respuesta)
    on conflict (reunion, miembro) do update set respuesta = excluded.respuesta, actualizado = now();
end $$;

-- De la primera versión, con Firebase: qué aviso corresponde mandar y a qué celulares
create or replace function public.krabor_aviso(p_tipo text, p_reunion uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r krabor_reuniones := krabor_reunion_mia(p_reunion, p_tipo is distinct from 'respuesta'); m krabor_miembros := krabor_yo_en(r.mundo); v_resp text; v_titulo text; v_texto text;
begin
  if p_tipo = 'respuesta' then
    select respuesta into v_resp from krabor_asistencias where reunion = p_reunion and miembro = m.id;
    if v_resp is null then raise exception 'Todavía no respondiste.'; end if;
    v_titulo := m.nombre || case v_resp when 'si' then ' va' when 'no' then ' no puede ir' else ' quizás vaya' end;
    v_texto := r.titulo;
  elsif p_tipo = 'cancelada' then v_titulo := 'Reunión cancelada'; v_texto := r.titulo;
  else v_titulo := 'Nueva reunión: ' || r.titulo; v_texto := '¿Podés venir? Tocá para responder.';
  end if;
  return jsonb_build_object('titulo', v_titulo, 'texto', v_texto, 'fecha', r.fecha, 'tokens', (
    select coalesce(jsonb_agg(d.token), '[]') from krabor_dispositivos d join piedra_sesiones s on s.uid = d.uid
      join krabor_participantes p on p.integrante = s.integrante and p.mundo = r.mundo join krabor_miembros x on x.id = p.miembro
      where x.id <> m.id and (p_tipo <> 'respuesta' or x.es_dm)));
end $$;

-- ---------- Oráculo ----------

/* p_general: el Oráculo de reglas, sin mundo. El límite de 40 por día es por persona, entre todos. */
create or replace function public.krabor_consulta_nueva(p_pregunta text, p_mundo uuid default null, p_general boolean default false) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare m krabor_miembros := krabor_yo_en(case when p_general then null else p_mundo end); yo piedra_integrantes := piedra_yo(); v uuid;
begin
  if trim(coalesce(p_pregunta, '')) = '' then raise exception 'Escribí una pregunta.'; end if;
  perform 1 from piedra_integrantes where id = yo.id for update;   -- de a una por persona, para que el límite valga
  if (select count(*) from krabor_consultas where creado > now() - interval '1 day' and integrante = yo.id) >= 40 then
    raise exception 'Llegaste al máximo de 40 preguntas por día.';
  end if;
  insert into krabor_consultas (miembro, integrante, pregunta) values (case when not p_general then m.id end, yo.id, left(p_pregunta, 1000)) returning id into v;
  return v;
end $$;

create or replace function public.krabor_consulta_responder(p_id uuid, p_respuesta text, p_fuentes jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo();
begin
  update krabor_consultas set respuesta = p_respuesta, fuentes = coalesce(p_fuentes, '[]') where id = p_id and integrante = yo.id and respuesta is null;
end $$;

/* La charla de un mundo o la de reglas. Si un usuario de Foundry pasa a otra persona, no ve lo que preguntó la anterior. */
create or replace function public.krabor_consultas_lista(p_mundo uuid default null, p_general boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m krabor_miembros := krabor_yo_en(case when p_general then null else p_mundo end); yo piedra_integrantes := piedra_yo();
begin
  return (select coalesce(jsonb_agg(to_jsonb(c) order by c.creado), '[]') from (
    select id, pregunta, respuesta, fuentes, creado from krabor_consultas
    where respuesta is not null and ((p_general and miembro is null and integrante = yo.id) or (not p_general and miembro = m.id and coalesce(integrante, yo.id) = yo.id))
    order by creado desc limit 30) c);
end $$;

-- ---------- El grupo ----------

/* `dnd` es quién soy en el mundo más antiguo, para las versiones anteriores. La actual usa `mundos`. */
create or replace function public.piedra_perfil() returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare i piedra_integrantes := piedra_yo();
begin
  return jsonb_build_object('id', i.id, 'nombre', i.nombre, 'sobre', i.sobre, 'admin', i.admin,
    'dnd', case when exists (select 1 from krabor_participantes where integrante = i.id) then krabor_perfil() end,
    'mundos', (select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'nombre', w.nombre, 'sistema_nombre', w.sistema_nombre, 'archivado', w.archivado is not null,
        'conectado', w.foundry_nombre is not null, 'miembro', m.id, 'soy', m.nombre, 'es_dm', m.es_dm) order by w.archivado is not null, not w.principal, w.creado, w.id), '[]')
      from krabor_participantes p join krabor_miembros m on m.id = p.miembro join krabor_mundos w on w.id = p.mundo where p.integrante = i.id));
end $$;

/* Entrar a un mundo con el código que da su DM. El código del DM del mundo principal además da la administración del grupo. */
create or replace function public.piedra_dnd_entrar(p_codigo text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo(); m krabor_miembros := krabor_usar_codigo(p_codigo, yo.id);
begin
  if m.es_dm and exists (select 1 from krabor_mundos where id = m.mundo and principal) then update piedra_integrantes set admin = true where id = yo.id; end if;
  return piedra_perfil();
end $$;

/*
 * La primera versión de la app entraba al grupo directo con un código de D&D. Queda solo para el mundo principal, y solo para quien no juega en otro:
 * si no, el DM de un mundo podría usar el código de un jugador para entrar como esa persona y ver los otros mundos de ella.
 */
create or replace function public.krabor_unirse(p_codigo text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_i uuid; m krabor_miembros; v_codigo text := upper(regexp_replace(coalesce(p_codigo, ''), '[^0-9A-Za-z]', '', 'g'));
begin
  if auth.uid() is null then raise exception 'Falta iniciar sesión.'; end if;
  select x.* into m from krabor_miembros x where x.codigo = v_codigo for update;
  if m.id is null then raise exception 'Esa invitación no existe o ya se usó. Pedile otra al DM.'; end if;
  select integrante into v_i from piedra_sesiones where uid = auth.uid();
  if v_i is null then
    if not exists (select 1 from krabor_mundos where id = m.mundo and principal) then
      raise exception 'Primero entrá al grupo con el enlace de invitación. Después poné este código en la pestaña D&D.';
    end if;
    select integrante into v_i from krabor_participantes where miembro = m.id;
    if v_i is null then insert into piedra_integrantes (nombre, admin) values (m.nombre, m.es_dm) returning id into v_i;
    elsif exists (select 1 from krabor_participantes where integrante = v_i and mundo <> m.mundo) then
      raise exception 'Ese código es de alguien que ya está en el grupo. Para entrar desde otro celular, pedile un código a quien administra.';
    end if;
    insert into piedra_sesiones (uid, integrante) values (auth.uid(), v_i);
  end if;
  perform krabor_usar_codigo(p_codigo, v_i);
  return krabor_perfil(m.mundo);
end $$;

create or replace function public.piedra_unirse(p_codigo text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare i piedra_integrantes;
begin
  if auth.uid() is null then raise exception 'Falta iniciar sesión.'; end if;
  update piedra_integrantes set codigo = null
    where codigo = upper(regexp_replace(coalesce(p_codigo, ''), '[^0-9A-Za-z]', '', 'g')) returning * into i;
  if i.id is null then perform krabor_unirse(p_codigo);   -- invitación copiada desde Foundry
  else insert into piedra_sesiones (uid, integrante) values (auth.uid(), i.id) on conflict (uid) do update set integrante = excluded.integrante;
  end if;
  return piedra_perfil();
end $$;

create or replace function public.piedra_salir() returns void
language sql security definer set search_path = public, pg_temp as $$ delete from piedra_sesiones where uid = auth.uid() $$;

create or replace function public.krabor_salir() returns void
language sql security definer set search_path = public, pg_temp as $$ delete from piedra_sesiones where uid = auth.uid() $$;

create or replace function public.krabor_dispositivo(p_token text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform krabor_yo_en(null);
  delete from krabor_dispositivos where uid = auth.uid();
  insert into krabor_dispositivos (token, uid) values (p_token, auth.uid()) on conflict (token) do update set uid = excluded.uid;
end $$;

/* `miembro` es para las versiones anteriores: quién es cada uno en el mundo más antiguo de quien pregunta. */
create or replace function public.piedra_grupo_lista() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo(); v uuid;
begin
  if exists (select 1 from krabor_participantes where integrante = yo.id) then v := (krabor_yo_en(null)).mundo; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'nombre', i.nombre, 'sobre', i.sobre, 'admin', i.admin, 'yo', i.id = yo.id,
      'unido', exists (select 1 from piedra_sesiones s where s.integrante = i.id),
      'miembro', (select p.miembro from krabor_participantes p where p.integrante = i.id and p.mundo = v),
      'juegos', (select coalesce(jsonb_agg(j.nombre order by j.nombre), '[]') from piedra_juegos j where j.duenio = i.id))
    order by lower(i.nombre)), '[]') from piedra_integrantes i);
end $$;

create or replace function public.piedra_integrante_quitar(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo_admin();
begin
  if p_id = yo.id then raise exception 'No podés sacarte a vos.'; end if;
  if exists (select 1 from krabor_participantes p join krabor_miembros m on m.id = p.miembro and m.es_dm join krabor_mundos w on w.id = p.mundo and w.archivado is null
      where p.integrante = p_id and not exists (select 1 from krabor_participantes o join krabor_miembros x on x.id = o.miembro and x.es_dm where o.mundo = p.mundo and o.integrante <> p_id)) then
    raise exception 'Es quien dirige un mundo activo, y se quedaría sin DM. Antes hay que archivar ese mundo.';
  end if;
  delete from krabor_consultas where integrante = p_id and miembro is null;
  delete from krabor_miembros where manual and id in (select miembro from krabor_participantes where integrante = p_id);
  delete from piedra_integrantes where id = p_id;
end $$;

/*
 * Da, cambia o quita el acceso de una persona a un mundo. Solo su DM, porque así se ven las fichas y la wiki de ese usuario.
 * p_miembro null = sacarla de p_mundo. Si estaba sumada a mano, el usuario de Foundry se queda con sus respuestas y sus preguntas.
 */
create or replace function public.piedra_vincular(p_id uuid, p_miembro text, p_mundo uuid default null) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare dm krabor_miembros := krabor_yo_en(null); yo piedra_integrantes := piedra_yo(); v krabor_miembros; v_antes krabor_miembros;
begin
  if p_miembro is not null then
    select x.* into v from krabor_miembros x join krabor_participantes p on p.mundo = x.mundo and p.integrante = yo.id
      where x.id = p_miembro and not x.manual and (p_mundo is null or x.mundo = p_mundo);
    if v.id is null then
      if not dm.es_dm then raise exception 'Solo el DM puede hacer eso.'; end if;
      raise exception 'Ese jugador ya no existe.';
    end if;
  end if;
  dm := krabor_dm_en(coalesce(v.mundo, p_mundo));
  if not exists (select 1 from piedra_integrantes where id = p_id) then raise exception 'Esa persona ya no está en el grupo.'; end if;
  if p_id = yo.id then
    -- El DM de un mundo creado en la app se puede emparejar con su usuario de Foundry, si es DM y no es de nadie
    if not (dm.manual and coalesce(v.es_dm, false)) or exists (select 1 from krabor_participantes where miembro = v.id) then
      raise exception 'Tu propio acceso de DM no se puede cambiar.';
    end if;
  elsif v.id = dm.id then raise exception 'Ese usuario es el tuyo.';
  end if;
  if v.id is not null then perform krabor_ligar(p_id, v.id); return; end if;
  select x.* into v_antes from krabor_miembros x join krabor_participantes p on p.miembro = x.id where p.integrante = p_id and p.mundo = dm.mundo;
  delete from krabor_participantes where miembro = v_antes.id;
  delete from krabor_miembros where id = v_antes.id and manual;
end $$;

-- ---------- Avisos ----------
-- Dicen de qué mundo son, y solo le llegan a quien participa en ese mundo.

create or replace function public.piedra_al_cambiar_reunion() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_mundo text; v_titulo text; v_texto text := '¿Podés venir? Tocá para responder.';
begin
  select nombre into v_mundo from krabor_mundos where id = new.mundo;
  if tg_op = 'INSERT' then v_titulo := v_mundo || ': ' || new.titulo;
  elsif new.cancelada and not old.cancelada then v_titulo := v_mundo || ': reunión cancelada'; v_texto := new.titulo;
  elsif not new.cancelada and (old.cancelada or new.fecha <> old.fecha or new.lugar <> old.lugar) then v_titulo := v_mundo || ': cambió ' || new.titulo;
  else return new; end if;
  insert into piedra_avisos (para, titulo, texto, fecha, donde, ref, mundo)
    select integrante, v_titulo, v_texto, new.fecha, 'dnd', new.id, new.mundo from krabor_participantes where mundo = new.mundo and integrante is distinct from piedra_quien();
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
    insert into piedra_avisos (para, titulo, texto, fecha, donde, ref, mundo)
      select d.integrante, i.nombre || v_que, w.nombre || ': ' || r.titulo, r.fecha, 'dnd', r.id, r.mundo
      from krabor_reuniones r join krabor_mundos w on w.id = r.mundo join krabor_participantes p on p.miembro = new.miembro join piedra_integrantes i on i.id = p.integrante
        join krabor_participantes d on d.mundo = r.mundo and d.integrante <> p.integrante join krabor_miembros x on x.id = d.miembro and x.es_dm
      where r.id = new.reunion;
  end if;
  return new;
end $$;

/* Avisos posteriores a p_desde. Con null no devuelve ninguno: solo dice desde dónde empezar. */
create or replace function public.piedra_avisos_nuevos(p_desde bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo();
begin
  return jsonb_build_object('ultimo', (select coalesce(max(id), 0) from piedra_avisos where para = yo.id),
    'avisos', (select coalesce(jsonb_agg(to_jsonb(a) order by a.id), '[]') from (
      select v.id, v.titulo, v.texto, v.fecha, v.donde, v.ref, v.mundo from piedra_avisos v where v.para = yo.id and v.id > p_desde
        and (v.donde <> 'dnd' or exists (select 1 from krabor_participantes p where p.integrante = yo.id and p.mundo = v.mundo))
      order by v.id desc limit 10) a));
end $$;

/* Igual que en el archivo 5, con dos cambios: lo de D&D se descarta según ESE mundo, y el aviso lleva de qué mundo es. La función piedra-push no cambia. */
create or replace function public.piedra_al_reclamar_push(p_secreto text) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare c piedra_push_config; v jsonb;
begin
  select * into c from piedra_push_config where id = 1;
  if p_secreto is null or p_secreto is distinct from c.secreto then raise exception 'El secreto no coincide.' using hint = 'secreto'; end if;
  -- Se descarta lo viejo y lo que esa persona ya no tiene que ver: cambió quién usa el dispositivo o dejó ese mundo
  delete from piedra_push_envios e using piedra_avisos a, piedra_push_suscripciones p, piedra_sesiones s
    where a.id = e.aviso and p.id = e.suscripcion and s.uid = p.uid
      and (a.creado < now() - interval '12 hours' or a.para <> s.integrante
        or (a.donde = 'dnd' and not exists (select 1 from krabor_participantes k where k.integrante = s.integrante and k.mundo = a.mundo)));
  with libres as (select id from piedra_push_envios where proximo <= now() order by id limit 100 for update skip locked),
    tomados as (update piedra_push_envios e set intentos = e.intentos + 1, proximo = now() + interval '150 seconds' from libres where e.id = libres.id
      returning e.id, e.aviso, e.suscripcion)
  select jsonb_agg(jsonb_build_object('id', t.id, 'endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth,
      'aviso', jsonb_build_object('id', a.id, 'titulo', a.titulo, 'texto', a.texto, 'fecha', a.fecha, 'donde', a.donde, 'ref', a.ref)
        || case when a.mundo is null then '{}' else jsonb_build_object('mundo', a.mundo) end) order by t.id)
    into v from tomados t join piedra_avisos a on a.id = t.aviso join piedra_push_suscripciones p on p.id = t.suscripcion;
  return jsonb_build_object('envios', coalesce(v, '[]'), 'publica', c.publica, 'privada', c.privada);
end $$;

-- ---------- Permisos: nadie puede llamar nada, salvo lo que se habilita acá ----------

do $$ declare f record; begin
  for f in select p.oid::regprocedure as firma, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
    and (p.proname like 'krabor\_%' or p.proname in ('piedra_permiso', 'piedra_al_llamar_push', 'piedra_al_cambiar_nombre', 'piedra_al_cambiar_reunion', 'piedra_al_responder',
      'piedra_al_reclamar_push', 'piedra_perfil', 'piedra_dnd_entrar', 'piedra_unirse', 'piedra_salir', 'piedra_grupo_lista', 'piedra_integrante_quitar', 'piedra_vincular',
      'piedra_avisos_nuevos')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.firma);
    if f.proname in ('krabor_sync') then execute format('grant execute on function %s to anon, authenticated', f.firma);
    elsif f.proname in ('krabor_perfil', 'krabor_unirse', 'krabor_salir', 'krabor_dispositivo', 'krabor_miembros_lista', 'krabor_invitar', 'krabor_fichas_lista',
      'krabor_wiki_lista', 'krabor_wiki_leer', 'krabor_wiki_buscar', 'krabor_reuniones_lista', 'krabor_reunion_guardar', 'krabor_reunion_cancelar', 'krabor_asistir', 'krabor_aviso',
      'krabor_consulta_nueva', 'krabor_consulta_responder', 'krabor_consultas_lista', 'krabor_mundos_lista', 'krabor_mundo_guardar', 'krabor_mundo_archivar',
      'krabor_mundo_conexion', 'krabor_mundo_clave_cambiar', 'krabor_jugador_sumar', 'piedra_perfil', 'piedra_dnd_entrar', 'piedra_unirse', 'piedra_salir', 'piedra_grupo_lista',
      'piedra_integrante_quitar', 'piedra_vincular', 'piedra_avisos_nuevos') then
      execute format('grant execute on function %s to authenticated', f.firma);
    end if;
    if f.proname = 'piedra_al_reclamar_push' then execute format('grant execute on function %s to service_role', f.firma); end if;
  end loop;
end $$;

commit;

notify pgrst, 'reload schema';
select nombre as "Mundo", case when principal then 'el de siempre' else 'nuevo' end as "Cuál es",
  (select count(*) from public.krabor_participantes p where p.mundo = m.id) as "Personas",
  (select count(*) from public.krabor_fichas f where f.mundo = m.id) as "Fichas",
  (select count(*) from public.krabor_wiki w where w.mundo = m.id) as "Páginas" from public.krabor_mundos m order by principal desc, creado;
