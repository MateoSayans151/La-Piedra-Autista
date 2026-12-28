-- La Piedra Autista, versión 3: juegos con foto, partidos de fútbol, avisos libres y registro de errores.
-- Correr DESPUÉS de 2-la-piedra.sql, en Supabase → SQL Editor → Run. Se puede repetir sin perder datos.

-- Control: con 6-mundos.sql ya instalado, este archivo volvería atrás funciones que ahora separan los mundos.
do $$ begin
  if to_regclass('public.krabor_mundos') is not null then
    raise exception 'No hace falta correr este archivo: la base ya está en una versión más nueva (6-mundos.sql). No se cambió nada.';
  end if;
end $$;

-- La Piedra Autista: juegos con foto y descripción, y juntadas de juegos de mesa o de fútbol.
-- Correr DESPUÉS de 2-la-piedra.sql. Se puede repetir sin perder datos.
-- No reemplaza ninguna función del archivo 2: usa nombres nuevos, así volver a correr ese archivo no deshace nada de este.

alter table public.piedra_juegos add column if not exists descripcion text not null default '';   -- de qué se trata

create table if not exists public.piedra_juego_fotos (   -- aparte, para no bajar las fotos con cada lista
  juego uuid primary key references public.piedra_juegos(id) on delete cascade,
  foto text not null,                  -- JPEG en base64, ya achicado por el celular
  version bigint not null              -- cambia con cada foto: la app guarda la foto y la vuelve a pedir solo si cambió
);

alter table public.piedra_juntadas add column if not exists tipo text not null default 'comun' check (tipo in ('comun', 'juegos', 'futbol'));

create table if not exists public.piedra_partidos (   -- lo propio de una juntada de fútbol
  juntada uuid primary key references public.piedra_juntadas(id) on delete cascade,
  lado int not null check (lado between 5 and 8),   -- jugadores por equipo
  mapa text not null default '',       -- dirección o enlace de Google Maps
  reservo uuid references public.piedra_integrantes(id) on delete set null,   -- a quién hay que pagarle
  por_persona int check (por_persona > 0),
  total int check (total > 0)
);

do $$ declare t text; begin
  foreach t in array array['juego_fotos', 'partidos'] loop
    execute format('alter table public.piedra_%s enable row level security', t);
    execute format('revoke all on public.piedra_%s from anon, authenticated', t);
  end loop;
end $$;

-- ---------- Juegos ----------

/* La lista de siempre más la descripción y la versión de la foto (null = no tiene) */
create or replace function public.piedra_juegos_todos() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(x.j || jsonb_build_object('descripcion', g.descripcion, 'foto', f.version) order by x.n), '[]')
  from jsonb_array_elements(piedra_juegos_lista()) with ordinality x(j, n)
    join piedra_juegos g on g.id = (x.j->>'id')::uuid left join piedra_juego_fotos f on f.juego = g.id
$$;

/* p_version no se usa acá: hace que la app guarde cada foto por separado */
create or replace function public.piedra_juego_foto(p_juego uuid, p_version bigint) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform piedra_yo();
  return (select foto from piedra_juego_fotos where juego = p_juego);
end $$;

create or replace function public.piedra_al_revisar_foto(p_foto text) returns void
language plpgsql immutable set search_path = pg_catalog as $$
begin
  if length(p_foto) > 400000 then raise exception 'La foto es demasiado pesada.'; end if;
  if p_foto !~ '^/9j/[A-Za-z0-9+/]+={0,2}$' or length(p_foto) % 4 <> 0 then raise exception 'Esa foto no sirve: tiene que ser un JPEG.'; end if;   -- "/9j/" es como empieza un JPEG en base64
end $$;

/* Crea o cambia un juego. p_foto: null = dejar la que está, '' = sacarla, si no el JPEG en base64. */
create or replace function public.piedra_juego_cargar(p_id uuid, p_nombre text, p_minimo int, p_maximo int, p_minutos int, p_descripcion text, p_notas text, p_foto text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v uuid := piedra_juego_guardar(p_id, p_nombre, p_minimo, p_maximo, p_minutos, p_notas);   -- acá se controla el permiso
begin
  if v is null then raise exception 'Ese juego ya no existe.'; end if;
  update piedra_juegos set descripcion = left(trim(coalesce(p_descripcion, '')), 1000) where id = v;
  if p_foto = '' then delete from piedra_juego_fotos where juego = v;
  elsif p_foto is not null then
    perform piedra_al_revisar_foto(p_foto);
    insert into piedra_juego_fotos (juego, foto, version) values (v, p_foto, (extract(epoch from clock_timestamp()) * 1000000)::bigint)
      on conflict (juego) do update set foto = excluded.foto, version = excluded.version;
  end if;
  return v;
end $$;

-- ---------- Juntadas de juegos y de fútbol ----------

/* La lista de siempre más el tipo y, si es fútbol, los datos del partido */
create or replace function public.piedra_juntadas_todas() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo();
begin
  return (select coalesce(jsonb_agg(x.j || jsonb_build_object('tipo', j.tipo, 'partido', case when j.tipo = 'futbol' and p.juntada is not null then
      jsonb_build_object('lado', p.lado, 'mapa', p.mapa, 'reservo', r.nombre, 'reservo_id', r.id, 'reserve_yo', r.id is not distinct from yo.id,
        'por_persona', p.por_persona, 'total', p.total, 'editable', yo.admin or coalesce(yo.id = j.creador, false) or coalesce(yo.id = p.reservo, false)) end) order by x.n), '[]')
    from jsonb_array_elements(piedra_juntadas_lista()) with ordinality x(j, n) join piedra_juntadas j on j.id = (x.j->>'id')::uuid
      left join piedra_partidos p on p.juntada = j.id left join piedra_integrantes r on r.id = p.reservo);
end $$;

/* Acepta una dirección escrita o un enlace https de Google Maps */
create or replace function public.piedra_al_revisar_mapa(p_mapa text) returns text
language plpgsql immutable set search_path = pg_catalog as $$
declare v text := trim(coalesce(p_mapa, ''));
begin
  if v ~* '^[a-z][a-z0-9+.-]*://' and v !~ '^https://((www\.)?google\.(com(\.[a-z]{2})?|co\.[a-z]{2}|[a-z]{2})/maps([/?#]\S*)?|maps\.google\.(com(\.[a-z]{2})?|co\.[a-z]{2}|[a-z]{2})(/\S*)?|maps\.app\.goo\.gl/\S+|goo\.gl/maps/\S+)$' then
    raise exception 'El enlace tiene que ser de Google Maps.';
  end if;
  if length(v) > 1000 then raise exception 'Esa dirección es demasiado larga.'; end if;
  return v;
end $$;

/* 4500 → $4.500 */
create or replace function public.piedra_al_escribir_plata(p_monto int) returns text
language sql immutable set search_path = pg_catalog as $$ select '$' || replace(to_char(p_monto, 'FM999,999,999'), ',', '.') $$;

/* Quién reservó la cancha y cuánto le paga cada uno. La app solo informa: no mueve plata. */
create or replace function public.piedra_partido_reservar(p_juntada uuid, p_reservo uuid, p_por_persona int, p_total int) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo(); j piedra_juntadas; p piedra_partidos; v_nombre text; v_monto int := nullif(p_por_persona, 0); v_total int := nullif(p_total, 0);
begin
  select * into j from piedra_juntadas where id = p_juntada;
  select * into p from piedra_partidos where juntada = p_juntada for update;
  if j.id is null or p.juntada is null or j.tipo <> 'futbol' then raise exception 'Ese partido ya no existe.'; end if;
  if j.cancelada then raise exception 'Esa juntada se canceló.'; end if;
  -- Si nadie la reservó, cualquiera puede decir «la reservé yo»
  if not (yo.admin or coalesce(yo.id = j.creador, false) or coalesce(yo.id = p.reservo, false) or (p.reservo is null and coalesce(p_reservo = yo.id, false))) then
    raise exception 'Solo puede cambiarlo quien reservó la cancha o quien organiza.';
  end if;
  if v_monto not between 1 and 9999999 or v_total not between 1 and 99999999 then raise exception 'Revisá el monto: no parece correcto.'; end if;
  if p_reservo is not null then
    select nombre into v_nombre from piedra_integrantes where id = p_reservo;
    if v_nombre is null then raise exception 'Esa persona ya no está en el grupo.'; end if;
  end if;
  update piedra_partidos set reservo = p_reservo, por_persona = v_monto, total = v_total where juntada = p_juntada;
  if v_monto is not null and (v_monto is distinct from p.por_persona or p_reservo is distinct from p.reservo) then
    insert into piedra_avisos (para, titulo, texto, fecha, donde, ref)
      select a.integrante, j.titulo || ': ' || piedra_al_escribir_plata(v_monto) || ' cada uno',
        case when a.integrante = p_reservo then 'Cada uno te paga a vos.' when v_nombre is not null then 'Se le paga a ' || v_nombre || '.' else 'Todavía no se sabe a quién se le paga.' end,
        j.fecha, 'grupo', j.id
      from piedra_asistencias a where a.juntada = j.id and a.respuesta = 'si' and a.integrante <> yo.id;
  end if;
end $$;

/*
 * Crea o cambia una juntada de cualquier tipo.
 * p_juegos: ids de juegos para sumar (los que ya estaban no se tocan; se sacan desde la juntada).
 * p_partido: { lado, mapa } y, solo al crearla, también { reservo_yo, por_persona, total }.
 */
create or replace function public.piedra_juntada_armar(p_id uuid, p_titulo text, p_fecha timestamptz, p_casa uuid, p_lugar text, p_notas text,
  p_tipo text, p_juegos jsonb, p_partido jsonb) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo(); v uuid; g record; v_mapa text;
begin
  if p_tipo is null or p_tipo not in ('comun', 'juegos', 'futbol') then raise exception 'Elegí qué tipo de juntada es.'; end if;
  if p_tipo = 'futbol' then
    if coalesce((p_partido->>'lado')::int, 0) not between 5 and 8 then raise exception 'Elegí de cuánto es el partido.'; end if;
    v_mapa := piedra_al_revisar_mapa(p_partido->>'mapa');
  end if;
  v := piedra_juntada_guardar(p_id, p_titulo, p_fecha, case when p_tipo = 'futbol' then null else p_casa end, p_lugar, p_notas);   -- acá se controla el permiso
  update piedra_juntadas set tipo = p_tipo where id = v and tipo <> p_tipo;
  if p_tipo = 'futbol' then
    insert into piedra_partidos (juntada, lado, mapa) values (v, (p_partido->>'lado')::int, v_mapa)
      on conflict (juntada) do update set lado = excluded.lado, mapa = excluded.mapa;
    if p_id is null and coalesce((p_partido->>'reservo_yo')::boolean, false) then
      perform piedra_partido_reservar(v, yo.id, (p_partido->>'por_persona')::int, (p_partido->>'total')::int);
    end if;
  end if;
  if p_tipo = 'juegos' and jsonb_typeof(p_juegos) = 'array' then
    for g in select x.id, x.duenio from piedra_juegos x where x.id::text in (select jsonb_array_elements_text(p_juegos)) order by lower(x.nombre) limit 30 loop
      perform piedra_cosa_agregar(v, 'juego', null, g.id, g.duenio = yo.id);   -- los míos los llevo yo
    end loop;
  end if;
  return v;
end $$;

-- ---------- Permisos ----------

do $$ declare f record; begin
  for f in select p.oid::regprocedure as firma, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
    and p.proname in ('piedra_juegos_todos', 'piedra_juego_foto', 'piedra_juego_cargar', 'piedra_juntadas_todas', 'piedra_partido_reservar', 'piedra_juntada_armar',
      'piedra_al_revisar_foto', 'piedra_al_revisar_mapa', 'piedra_al_escribir_plata') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.firma);
    if f.proname not like 'piedra\_al\_%' then execute format('grant execute on function %s to authenticated', f.firma); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';

-- ---------- Avisos libres ----------
-- Cualquiera del grupo le manda a los demás un aviso con lo que quiera. Va después de 2-la-piedra.sql y se puede repetir.

create table if not exists public.piedra_mensajes (
  id uuid primary key default gen_random_uuid(),
  autor uuid not null references public.piedra_integrantes(id) on delete cascade,
  texto text not null,
  borrado boolean not null default false,   -- queda vacío, para que borrar no sirva para saltearse el límite
  creado timestamptz not null default now()
);
create index if not exists piedra_mensajes_creado on public.piedra_mensajes (creado desc);
alter table public.piedra_mensajes enable row level security;
revoke all on public.piedra_mensajes from anon, authenticated;

create or replace function public.piedra_mensaje_mandar(p_texto text) returns uuid
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo(); v uuid; v_texto text := trim(coalesce(p_texto, ''));
begin
  if v_texto = '' then raise exception 'Falta escribir el aviso.'; end if;
  if length(v_texto) > 300 then raise exception 'El aviso es muy largo: hasta 300 letras.'; end if;
  perform 1 from piedra_integrantes where id = yo.id for update;   -- de a uno por persona, para que el límite valga
  if (select count(*) from piedra_mensajes where autor = yo.id and creado > now() - interval '10 minutes') >= 5 then
    raise exception 'Mandaste muchos avisos seguidos. Esperá unos minutos.';
  end if;
  insert into piedra_mensajes (autor, texto) values (yo.id, v_texto) returning id into v;
  insert into piedra_avisos (para, titulo, texto, donde, ref)
    select id, yo.nombre, v_texto, 'mensaje', v from piedra_integrantes where id <> yo.id;
  delete from piedra_mensajes where creado < now() - interval '14 days';
  delete from piedra_avisos where creado < now() - interval '30 days';
  return v;
end $$;

create or replace function public.piedra_mensajes_lista() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo();
begin
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.fecha desc), '[]') from (
    select m.id, i.nombre as autor, m.texto, m.creado as fecha, m.autor = yo.id as mio, (m.autor = yo.id or yo.admin) as borrable
    from piedra_mensajes m join piedra_integrantes i on i.id = m.autor
    where not m.borrado and m.creado > now() - interval '14 days' order by m.creado desc limit 20) x);
end $$;

/* Lo saca de la lista y frena la notificación en los celulares que todavía no la mostraron */
create or replace function public.piedra_mensaje_borrar(p_id uuid) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_autor uuid;
begin
  perform piedra_yo();
  select autor into v_autor from piedra_mensajes where id = p_id;
  if not found then return; end if;
  perform piedra_permiso(v_autor);
  update piedra_mensajes set borrado = true, texto = '' where id = p_id;
  delete from piedra_avisos where donde = 'mensaje' and ref = p_id;
end $$;

revoke execute on function public.piedra_mensaje_mandar(text), public.piedra_mensajes_lista(), public.piedra_mensaje_borrar(uuid) from public, anon, authenticated;
grant execute on function public.piedra_mensaje_mandar(text), public.piedra_mensajes_lista(), public.piedra_mensaje_borrar(uuid) to authenticated;
notify pgrst, 'reload schema';

-- ---------- Registro de errores ----------
-- La app y el Oráculo anotan acá sus fallos. Solo los ve quien administra el grupo. Se puede correr las veces que haga falta.

create table if not exists public.piedra_errores (
  id bigint generated always as identity primary key,
  uid uuid not null,                   -- el celular donde pasó
  integrante uuid references public.piedra_integrantes(id) on delete set null,   -- null = todavía no estaba en el grupo
  origen text not null,                -- oraculo, app, avisos…
  mensaje text not null,
  detalle text not null default '',    -- el de la última vez
  version text not null default '',    -- versión de la app
  veces integer not null default 1,    -- los repetidos se suman en vez de ocupar otra fila
  creado timestamptz not null default now(),
  ultimo timestamptz not null default now(),
  unique (uid, origen, mensaje, version)
);
create index if not exists piedra_errores_ultimo on public.piedra_errores (ultimo desc);
alter table public.piedra_errores enable row level security;
revoke all on public.piedra_errores from anon, authenticated;

/* Anota un error. Nunca falla: si no puede anotar, sigue de largo. */
create or replace function public.piedra_error_anotar(p_origen text, p_mensaje text, p_detalle text, p_version text) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_quien uuid;
begin
  if auth.uid() is null or trim(coalesce(p_mensaje, '')) = '' then return; end if;
  select integrante into v_quien from piedra_sesiones where uid = auth.uid();
  insert into piedra_errores as e (uid, integrante, origen, mensaje, detalle, version)
    values (auth.uid(), v_quien, coalesce(nullif(left(trim(p_origen), 40), ''), 'app'), left(trim(p_mensaje), 300),
      left(coalesce(p_detalle, ''), 2000), left(coalesce(p_version, ''), 40))
    on conflict (uid, origen, mensaje, version) do update
      set veces = least(e.veces, 999998) + 1, ultimo = clock_timestamp(), detalle = excluded.detalle, integrante = coalesce(excluded.integrante, e.integrante);
  -- Para que no se llene: 30 días, 50 por celular, 100 entre todos los que no están en el grupo y 1000 en total
  delete from piedra_errores where ultimo < now() - interval '30 days';
  delete from piedra_errores where id in (select id from piedra_errores where uid = auth.uid() order by ultimo desc, id desc offset 50);
  delete from piedra_errores where id in (select id from piedra_errores where integrante is null order by ultimo desc, id desc offset 100);
  delete from piedra_errores where id in (select id from piedra_errores order by ultimo desc, id desc offset 1000);
exception when others then null;
end $$;

create or replace function public.piedra_errores_lista() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform piedra_yo_admin();
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.ultimo desc, x.id desc), '[]') from (
    select e.id, e.creado, e.ultimo, i.nombre, e.origen, e.mensaje, e.detalle, e.version, e.veces
    from piedra_errores e left join piedra_integrantes i on i.id = e.integrante order by e.ultimo desc, e.id desc limit 200) x);
end $$;

create or replace function public.piedra_errores_borrar() returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  perform piedra_yo_admin();
  delete from piedra_errores where id is not null;
end $$;

revoke execute on function public.piedra_error_anotar(text, text, text, text), public.piedra_errores_lista(), public.piedra_errores_borrar() from public, anon, authenticated;
grant execute on function public.piedra_error_anotar(text, text, text, text), public.piedra_errores_lista(), public.piedra_errores_borrar() to authenticated;
notify pgrst, 'reload schema';
