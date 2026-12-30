-- La Piedra Autista: el Arcade. Minijuegos con tabla de la semana y campeones.
-- Correr en Supabase → SQL Editor → Run, con los archivos 1 a 6 ya instalados. Se puede repetir sin perder datos.
-- Se hace todo o nada: si algo falla, la base queda como estaba.
--
-- Cómo se compite:
--   · La semana va de lunes a domingo, en hora de Argentina.
--   · En cada juego cuenta la mejor marca de la semana. En la trivia se suman los puntos de cada día.
--   · Por juego: 5 puntos al primero, 3 al segundo, 2 al tercero y 1 al resto. Si empatan, va adelante quien llegó antes a esa marca.
--   · En la general suman los cuatro juegos. Si empatan, gana quien tenga más primeros puestos; si sigue igual, comparten el título.
--   · No hay nada programado: los campeones se calculan al mirar la tabla.
--
-- Para corregir una pregunta de la trivia: cambiarla abajo, sin tocar su número, y volver a correr este archivo.
-- Para sumar preguntas: agregarlas al final con números nuevos.

begin;

do $$ begin
  if to_regprocedure('public.piedra_yo()') is null or to_regclass('public.piedra_avisos') is null then
    raise exception 'Antes de este archivo hay que correr los anteriores, en orden, del 1 al 6.';
  end if;
end $$;

-- ---------- Tablas ----------

create table if not exists public.arcade_jugadores (   -- quien jugó alguna vez. Queda aunque salga del grupo, para no romper las semanas viejas
  id uuid primary key,                 -- el mismo de piedra_integrantes; a propósito sin referencia
  nombre text not null,                -- el último que tuvo: se usa cuando ya no está
  salio timestamptz                    -- cuándo dejó el grupo (null = sigue). Desde esa semana no cuenta más
);
create table if not exists public.arcade_partidas (   -- una fila por partida empezada. Se borran solas a los días
  id uuid primary key default gen_random_uuid(),
  jugador uuid not null references public.arcade_jugadores(id) on delete cascade,
  juego text not null check (juego in ('reflejos', 'viborita', 'apilar')),
  abierta timestamptz not null,
  cerrada timestamptz,                 -- cuándo llegó el puntaje: se acepta uno solo
  puntaje int
);
create index if not exists arcade_partidas_jugador on public.arcade_partidas (jugador, abierta);
create table if not exists public.arcade_marcas (   -- lo mejor de cada uno en cada juego y semana: de acá salen la tabla y los campeones
  semana date not null,                -- el lunes
  juego text not null check (juego in ('reflejos', 'viborita', 'apilar', 'trivia')),
  jugador uuid not null references public.arcade_jugadores(id) on delete cascade,
  puntaje int not null,                -- en reflejos son milésimas de segundo: menos es mejor
  cuando timestamptz not null,         -- cuándo llegó a ese puntaje: desempata
  primary key (semana, juego, jugador)
);
create table if not exists public.arcade_avisados (   -- a quién ya se le avisó que perdió el primer puesto, para no repetir
  semana date not null, juego text not null,
  jugador uuid not null references public.arcade_jugadores(id) on delete cascade,
  primary key (semana, juego, jugador)
);
create table if not exists public.arcade_preguntas (   -- el banco de la trivia. Nadie lo puede leer desde la app
  id int primary key,
  tema text not null,
  pregunta text not null,
  correcta text not null,
  otras text[] not null check (cardinality(otras) = 3)
);
create table if not exists public.arcade_trivias (   -- las cinco de cada día. Se sortean cuando entra la primera persona y no cambian más
  dia date not null,
  orden int not null check (orden between 1 and 5),
  pregunta int not null references public.arcade_preguntas(id),
  primary key (dia, orden), unique (pregunta, dia)
);
create table if not exists public.arcade_respuestas (
  jugador uuid not null references public.arcade_jugadores(id) on delete cascade,
  dia date not null, orden int not null,
  opciones text[] not null,            -- en el orden en que se le mostraron
  entregada timestamptz not null,      -- desde acá corre el tiempo
  contestada timestamptz,              -- null = la está pensando
  elegida text,                        -- null = no llegó a contestar
  puntos int not null default 0,
  primary key (jugador, dia, orden),
  foreign key (dia, orden) references public.arcade_trivias(dia, orden)
);

do $$ declare t text; begin
  foreach t in array array['jugadores', 'partidas', 'marcas', 'avisados', 'preguntas', 'trivias', 'respuestas'] loop
    execute format('alter table public.arcade_%s enable row level security', t);
    execute format('revoke all on public.arcade_%s from public, anon, authenticated', t);
  end loop;
end $$;

-- ---------- La semana ----------
-- Las funciones «arcade_al_…» son internas: la app no las puede llamar.

create or replace function public.arcade_al_ahora() returns timestamptz
language sql stable set search_path = pg_catalog as $$ select now() $$;

/* El día en Argentina */
create or replace function public.arcade_al_dia(p timestamptz) returns date
language sql stable set search_path = pg_catalog as $$ select (p at time zone 'America/Argentina/Buenos_Aires')::date $$;

/* El lunes de la semana de un día */
create or replace function public.arcade_al_lunes(p date) returns date
language sql immutable set search_path = pg_catalog as $$ select p - (extract(isodow from p)::int - 1) $$;

/* La medianoche con la que empieza un día en Argentina */
create or replace function public.arcade_al_empieza(p date) returns timestamptz
language sql stable set search_path = pg_catalog as $$ select p::timestamp at time zone 'America/Argentina/Buenos_Aires' $$;

/* En qué semana cuenta algo que empezó en p y llegó en p_llega. Lo que se empezó antes de la medianoche del domingo tiene 10 minutos para llegar;
   después de eso la semana ya no cambia y el puntaje va a la nueva. */
create or replace function public.arcade_al_semana_de(p timestamptz, p_llega timestamptz) returns date
language sql stable set search_path = public, pg_temp as $$
  select case when p_llega < arcade_al_empieza(l + 7) + interval '10 minutes' then l else arcade_al_lunes(arcade_al_dia(p_llega)) end
  from (select arcade_al_lunes(arcade_al_dia(p)) as l) x
$$;

-- ---------- La tabla ----------

/* Los puestos de cada juego entre dos semanas (los lunes). Quien dejó el grupo cuenta solo en las semanas que ya habían terminado. */
create or replace function public.arcade_al_puestos(p_desde date, p_hasta date)
returns table (semana date, juego text, jugador uuid, nombre text, puntaje int, cuando timestamptz, puesto int, puntos int)
language sql stable security definer set search_path = public, pg_temp as $$
  select x.semana, x.juego, x.jugador, x.nombre, x.puntaje, x.cuando, x.puesto::int, case x.puesto when 1 then 5 when 2 then 3 when 3 then 2 else 1 end
  from (select m.*, coalesce(i.nombre, j.nombre) as nombre,
      row_number() over (partition by m.semana, m.juego order by case when m.juego = 'reflejos' then m.puntaje else -m.puntaje end, m.cuando, m.jugador) as puesto
    from arcade_marcas m join arcade_jugadores j on j.id = m.jugador left join piedra_integrantes i on i.id = j.id
    where m.semana between p_desde and p_hasta and (j.salio is null or j.salio >= arcade_al_empieza(m.semana + 7))) x
$$;

create or replace function public.arcade_al_general(p_desde date, p_hasta date)
returns table (semana date, jugador uuid, nombre text, puntos int, primeros int, puesto int)
language sql stable security definer set search_path = public, pg_temp as $$
  select semana, jugador, nombre, sum(puntos)::int, (count(*) filter (where puesto = 1))::int,
    (rank() over (partition by semana order by sum(puntos) desc, count(*) filter (where puesto = 1) desc))::int
  from arcade_al_puestos(p_desde, p_hasta) group by semana, jugador, nombre
$$;

/* Todo lo que muestra la pantalla del Arcade */
create or replace function public.arcade_inicio() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo(); v_dia date := arcade_al_dia(arcade_al_ahora()); v_lunes date := arcade_al_lunes(v_dia);
begin
  return jsonb_build_object('desde', v_lunes, 'hasta', v_lunes + 6,
    'juegos', (select coalesce(jsonb_object_agg(x.juego, x.tabla), '{}') from (
      select t.juego, jsonb_agg(jsonb_build_object('nombre', t.nombre, 'puntaje', t.puntaje, 'puesto', t.puesto, 'yo', t.jugador = yo.id) order by t.puesto) as tabla
      from arcade_al_puestos(v_lunes, v_lunes) t group by t.juego) x),
    'general', (select coalesce(jsonb_agg(jsonb_build_object('nombre', g.nombre, 'puntos', g.puntos, 'primeros', g.primeros, 'puesto', g.puesto, 'yo', g.jugador = yo.id)
      order by g.puesto, lower(g.nombre)), '[]') from arcade_al_general(v_lunes, v_lunes) g),
    'campeones', (select coalesce(jsonb_agg(jsonb_build_object('desde', c.semana, 'hasta', c.semana + 6, 'nombres', c.nombres, 'puntos', c.puntos, 'yo', c.yo) order by c.semana desc), '[]') from (
      select g.semana, jsonb_agg(g.nombre order by lower(g.nombre)) as nombres, max(g.puntos) as puntos, bool_or(g.jugador = yo.id) as yo
      from arcade_al_general('-infinity', v_lunes - 7) g where g.puesto = 1 group by g.semana order by g.semana desc limit 12) c),
    'trivia_hechas', (select count(*) from arcade_respuestas where jugador = yo.id and dia = v_dia and contestada is not null));
end $$;

/* Cómo quedó alguien después de sumar algo en la semana */
create or replace function public.arcade_al_resultado(p_semana date, p_juego text, p_jugador uuid, p_puntaje int, p_cuando timestamptz) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with t as (select * from arcade_al_puestos(p_semana, p_semana) where juego = p_juego)
  select jsonb_build_object('puntaje', p_puntaje, 'mejor', (select puntaje from t where jugador = p_jugador), 'puesto', (select puesto from t where jugador = p_jugador),
    'record', exists (select 1 from t where jugador = p_jugador and cuando = p_cuando), 'jugadores', (select count(*) from t),
    'primero', (select jsonb_build_object('nombre', nombre, 'puntaje', puntaje, 'yo', jugador = p_jugador) from t where puesto = 1))
$$;

/* Quien pregunta, anotado como jugador. De a un pedido por persona: así no se puede hacer lo mismo dos veces a la vez. */
create or replace function public.arcade_al_jugador() returns uuid
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo();
begin
  insert into arcade_jugadores (id, nombre) values (yo.id, yo.nombre) on conflict (id) do update set nombre = excluded.nombre;
  return yo.id;
end $$;

/* Anota una marca. p_sumar: se agrega a lo que ya tenía en la semana (la trivia); si no, queda la mejor.
   Si con esto le saca el primer puesto a otro, le avisa: una vez por semana y por juego, como mucho. */
create or replace function public.arcade_al_anotar(p_semana date, p_juego text, p_jugador uuid, p_puntaje int, p_sumar boolean) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_ahora timestamptz := arcade_al_ahora(); v_antes uuid; v_despues record;
begin
  if p_puntaje <= 0 then return; end if;   -- con cero no se entra en la tabla
  perform pg_advisory_xact_lock(hashtext('arcade'), hashtext(p_juego));
  select jugador into v_antes from arcade_al_puestos(p_semana, p_semana) where juego = p_juego and puesto = 1;
  insert into arcade_marcas as m (semana, juego, jugador, puntaje, cuando) values (p_semana, p_juego, p_jugador, p_puntaje, v_ahora)
    on conflict (semana, juego, jugador) do update set puntaje = case when p_sumar then m.puntaje + excluded.puntaje else excluded.puntaje end, cuando = excluded.cuando
      where p_sumar or case when p_juego = 'reflejos' then excluded.puntaje < m.puntaje else excluded.puntaje > m.puntaje end;
  if not found or v_antes is null or v_antes = p_jugador or p_semana <> arcade_al_lunes(arcade_al_dia(v_ahora)) then return; end if;
  select * into v_despues from arcade_al_puestos(p_semana, p_semana) where juego = p_juego and puesto = 1;
  if v_despues.jugador <> p_jugador then return; end if;
  insert into arcade_avisados (semana, juego, jugador) values (p_semana, p_juego, v_antes) on conflict do nothing;
  if found then
    insert into piedra_avisos (para, titulo, texto, donde, ref)
      select i.id, v_despues.nombre || ' te sacó el primer puesto en ' || case p_juego when 'reflejos' then 'Reflejos' when 'viborita' then 'Viborita' when 'apilar' then 'Apilar piedras' else 'la trivia' end,
        'Ahora hay que superar ' || v_despues.puntaje || case p_juego when 'reflejos' then ' ms' else ' puntos' end || '. Tenés hasta el domingo.', 'arcade', gen_random_uuid()
      from piedra_integrantes i where i.id = v_antes;
  end if;
end $$;

/* Al sacar a alguien del grupo queda su nombre en las semanas viejas */
create or replace function public.arcade_al_quitar() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update arcade_jugadores set nombre = old.nombre, salio = arcade_al_ahora() where id = old.id;
  return old;
end $$;
create or replace trigger arcade_quitar before delete on public.piedra_integrantes for each row execute function public.arcade_al_quitar();

-- ---------- Reflejos, Viborita y Apilar piedras ----------

/* Empieza una partida: devuelve su número, que hace falta para anotar el puntaje */
create or replace function public.arcade_empezar(p_juego text) returns uuid
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare yo uuid := arcade_al_jugador(); v_ahora timestamptz := arcade_al_ahora(); v uuid;
begin
  if p_juego is null or p_juego not in ('reflejos', 'viborita', 'apilar') then raise exception 'Ese juego no existe.'; end if;
  delete from arcade_partidas where jugador = yo and abierta < v_ahora - interval '3 days';
  if (select count(*) from arcade_partidas where jugador = yo and abierta > v_ahora - interval '1 day') >= 500 then
    raise exception 'Por hoy ya jugaste demasiado. Descansá un rato.';
  end if;
  insert into arcade_partidas (jugador, juego, abierta) values (yo, p_juego, v_ahora) returning id into v;
  return v;
end $$;

/* Si ese puntaje se puede hacer en ese tiempo. No descubre a quien arma bien la trampa: frena los números imposibles. */
create or replace function public.arcade_al_creible(p_juego text, p_puntaje int, p_detalle jsonb, p_segundos numeric) returns boolean
language plpgsql immutable set search_path = pg_catalog as $$
declare v_rondas int; v_buenas int; v_suma numeric; v_minimo numeric; v_maximo numeric; v_tiempo numeric;
begin
  if p_puntaje is null or p_puntaje < 0 then return false; end if;
  if p_juego = 'viborita' then return p_puntaje <= least(252, 5 + 2 * p_segundos); end if;   -- el tablero tiene 255 lugares y la víbora empieza con 3
  if p_juego = 'apilar' then return p_puntaje <= least(4000, 2 + 4 * p_segundos); end if;      -- 2 puntos por piedra, como mucho, y medio segundo cada una
  -- Reflejos: las cinco rondas en milésimas. 1000 = tocó antes o no tocó. Las demás tardan, además, 1,5 s de espera como mínimo
  if jsonb_typeof(p_detalle) is distinct from 'array' then return false; end if;
  if exists (select 1 from jsonb_array_elements(p_detalle) x where jsonb_typeof(x) <> 'number') then return false; end if;
  select count(*), count(*) filter (where x < 1000), sum(x), min(x), max(x), coalesce(sum(x + 1500) filter (where x < 1000), 0)
    into v_rondas, v_buenas, v_suma, v_minimo, v_maximo, v_tiempo from (select value::numeric as x from jsonb_array_elements_text(p_detalle)) r;
  return v_rondas = 5 and v_minimo >= 100 and v_maximo <= 1000 and p_puntaje = round(v_suma / 5) and v_tiempo <= p_segundos * 1000;
end $$;

/* Anota el puntaje de una partida. Si se cortó internet, la app lo manda de nuevo: repetido da lo mismo y no cuenta dos veces. */
create or replace function public.arcade_terminar(p_partida uuid, p_puntaje int, p_detalle jsonb default null) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare yo uuid := arcade_al_jugador(); v_ahora timestamptz := arcade_al_ahora(); x arcade_partidas; v_semana date;
begin
  select * into x from arcade_partidas where id = p_partida and jugador = yo for update;
  if x.id is null then raise exception 'Esa partida no existe.'; end if;
  if x.cerrada is not null then
    if p_puntaje is distinct from x.puntaje then raise exception 'Esa partida ya se anotó.'; end if;
    return arcade_al_resultado(arcade_al_semana_de(x.abierta, x.cerrada), x.juego, yo, x.puntaje, x.cerrada);
  end if;
  if x.abierta < v_ahora - interval '2 days' then raise exception 'Esa partida es muy vieja: ya no se puede anotar.'; end if;
  if not arcade_al_creible(x.juego, p_puntaje, p_detalle, extract(epoch from v_ahora - x.abierta)) then raise exception 'Ese puntaje no es posible.'; end if;
  v_semana := arcade_al_semana_de(x.abierta, v_ahora);
  update arcade_partidas set cerrada = v_ahora, puntaje = p_puntaje where id = x.id;
  perform arcade_al_anotar(v_semana, x.juego, yo, p_puntaje, false);
  return arcade_al_resultado(v_semana, x.juego, yo, p_puntaje, v_ahora);
end $$;

-- ---------- Trivia ----------
-- La respuesta correcta sale de la base recién cuando la persona ya contestó (o se le acabó el tiempo), y el tiempo lo mide la base.

/* El día que está jugando: hoy, o ayer si la dejó por la mitad y pasaron menos de 10 minutos de la medianoche */
create or replace function public.arcade_al_dia_trivia(p_jugador uuid) returns date
language sql stable security definer set search_path = public, pg_temp as $$
  select case when arcade_al_ahora() < arcade_al_empieza(hoy) + interval '10 minutes'
    and (select count(contestada) from arcade_respuestas where jugador = p_jugador and dia = hoy - 1 having count(*) > 0) < 5 then hoy - 1 else hoy end
  from (select arcade_al_dia(arcade_al_ahora()) as hoy) x
$$;

/* Sortea las cinco del día si todavía no están. Primero las que menos veces salieron, así no se repite ninguna hasta usarlas todas; y de temas distintos si se puede. */
create or replace function public.arcade_al_sortear(p_dia date) returns void
language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from arcade_trivias where dia = p_dia) then return; end if;
  perform pg_advisory_xact_lock(hashtext('arcade'), hashtext('sorteo'));
  if exists (select 1 from arcade_trivias where dia = p_dia) then return; end if;   -- la sorteó otro mientras esperaba
  for i in 1..5 loop
    insert into arcade_trivias (dia, orden, pregunta) select p_dia, i, p.id from arcade_preguntas p
      where not exists (select 1 from arcade_trivias t where t.dia = p_dia and t.pregunta = p.id)
      order by (select count(*) from arcade_trivias t where t.pregunta = p.id),
        exists (select 1 from arcade_trivias t join arcade_preguntas q on q.id = t.pregunta where t.dia = p_dia and q.tema = p.tema), random() limit 1;
  end loop;
end $$;

/* Una respuesta ya cerrada, con la correcta */
create or replace function public.arcade_al_corregida(r public.arcade_respuestas) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('orden', r.orden, 'tema', q.tema, 'pregunta', q.pregunta, 'opciones', r.opciones, 'elegida', r.elegida, 'puntos', r.puntos, 'correcta', q.correcta)
  from arcade_trivias t join arcade_preguntas q on q.id = t.pregunta where t.dia = r.dia and t.orden = r.orden and r.contestada is not null
$$;

/* Cómo va mi trivia: solo lo que ya contesté */
create or replace function public.arcade_trivia() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo(); v_dia date := arcade_al_dia_trivia(yo.id);
begin
  return jsonb_build_object('dia', v_dia, 'empezada', exists (select 1 from arcade_respuestas where jugador = yo.id and dia = v_dia),
    'hechas', (select coalesce(jsonb_agg(arcade_al_corregida(r) order by r.orden), '[]') from arcade_respuestas r where r.jugador = yo.id and r.dia = v_dia and r.contestada is not null));
end $$;

/* Entrega la pregunta que sigue, sin decir cuál es la correcta. Si ya la había pedido, es la misma y el reloj sigue corriendo. */
create or replace function public.arcade_trivia_seguir() returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare yo uuid := arcade_al_jugador(); v_ahora timestamptz := arcade_al_ahora(); v_dia date := arcade_al_dia_trivia(yo); r arcade_respuestas; v_orden int; q arcade_preguntas;
begin
  perform arcade_al_sortear(v_dia);
  select * into r from arcade_respuestas where jugador = yo and dia = v_dia and contestada is null;
  if r.jugador is null then
    select count(*) + 1 into v_orden from arcade_respuestas where jugador = yo and dia = v_dia;
    if v_orden > 5 then raise exception 'La trivia de hoy ya la jugaste. Mañana hay otra.'; end if;
    insert into arcade_respuestas (jugador, dia, orden, opciones, entregada)
      select yo, v_dia, v_orden, array(select o from unnest(p.otras || p.correcta) o order by random()), v_ahora
      from arcade_trivias t join arcade_preguntas p on p.id = t.pregunta where t.dia = v_dia and t.orden = v_orden returning * into r;
  end if;
  select p.* into q from arcade_trivias t join arcade_preguntas p on p.id = t.pregunta where t.dia = v_dia and t.orden = r.orden;
  return jsonb_build_object('dia', v_dia, 'orden', r.orden, 'tema', q.tema, 'pregunta', q.pregunta, 'opciones', r.opciones,
    'queda', greatest(0, 15000 - round(extract(epoch from v_ahora - r.entregada) * 1000)));
end $$;

/* Contesta: p_opcion del 1 al 4, o null si se acabó el tiempo. 100 puntos por acertar y hasta 100 más por rapidez.
   Son 15 segundos, con 2 de changüí por la conexión. Contestar dos veces no cambia nada: devuelve lo que ya estaba. */
create or replace function public.arcade_trivia_contestar(p_dia date, p_orden int, p_opcion int) returns jsonb
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare yo uuid := arcade_al_jugador(); v_ahora timestamptz := arcade_al_ahora(); r arcade_respuestas; v_correcta text; v_seg numeric; v_semana date;
begin
  select * into r from arcade_respuestas where jugador = yo and dia = p_dia and orden = p_orden for update;
  if r.jugador is null then raise exception 'Esa pregunta todavía no te tocó.'; end if;
  v_semana := arcade_al_lunes(p_dia);
  if r.contestada is null then
    if v_ahora >= arcade_al_empieza(p_dia + 1) + interval '10 minutes' then raise exception 'La trivia de ese día ya cerró.'; end if;
    select p.correcta into v_correcta from arcade_trivias t join arcade_preguntas p on p.id = t.pregunta where t.dia = p_dia and t.orden = p_orden;
    v_seg := extract(epoch from v_ahora - r.entregada);
    update arcade_respuestas set contestada = v_ahora, elegida = case when v_seg <= 17 then opciones[p_opcion] end,
      puntos = case when v_seg <= 17 and opciones[p_opcion] = v_correcta then 100 + round(100 * (1 - least(greatest(v_seg - 0.5, 0) / 14.5, 1))) else 0 end
      where jugador = yo and dia = p_dia and orden = p_orden returning * into r;
    perform arcade_al_anotar(v_semana, 'trivia', yo, r.puntos, true);
  end if;
  return arcade_al_corregida(r) || case when p_orden < 5 then '{}' else jsonb_build_object('resultado', arcade_al_resultado(v_semana, 'trivia', yo,
    (select sum(puntos)::int from arcade_respuestas where jugador = yo and dia = p_dia), null)) end;
end $$;

-- ---------- Permisos: nadie puede llamar nada, salvo lo que se habilita acá ----------

do $$ declare f record; begin
  for f in select p.oid::regprocedure as firma, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'arcade\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.firma);
    if f.proname in ('arcade_inicio', 'arcade_empezar', 'arcade_terminar', 'arcade_trivia', 'arcade_trivia_seguir', 'arcade_trivia_contestar') then
      execute format('grant execute on function %s to authenticated', f.firma);
    end if;
  end loop;
end $$;

-- ---------- Las preguntas ----------
-- Número, tema, pregunta, la correcta y tres equivocadas. La app las mezcla.

insert into public.arcade_preguntas (id, tema, pregunta, correcta, otras) values
-- Argentina
(1, 'Argentina', '¿Cuál es la montaña más alta de la Argentina?', 'Aconcagua', array['Lanín', 'Fitz Roy', 'Ojos del Salado']),
(2, 'Argentina', '¿En qué provincia está el glaciar Perito Moreno?', 'Santa Cruz', array['Chubut', 'Tierra del Fuego', 'Neuquén']),
(3, 'Argentina', '¿En qué provincia están las cataratas del Iguazú, del lado argentino?', 'Misiones', array['Corrientes', 'Formosa', 'Chaco']),
(4, 'Argentina', '¿Quién creó la bandera argentina?', 'Manuel Belgrano', array['José de San Martín', 'Cornelio Saavedra', 'Mariano Moreno']),
(5, 'Argentina', '¿En qué ciudad se izó por primera vez la bandera argentina?', 'Rosario', array['Buenos Aires', 'San Miguel de Tucumán', 'Santa Fe']),
(6, 'Argentina', '¿En qué ciudad se declaró la independencia argentina?', 'San Miguel de Tucumán', array['Buenos Aires', 'Córdoba', 'Salta']),
(7, 'Argentina', '¿En qué año se declaró la independencia argentina?', '1816', array['1810', '1812', '1853']),
(8, 'Argentina', '¿Quién escribió el «Martín Fierro»?', 'José Hernández', array['Domingo Faustino Sarmiento', 'Esteban Echeverría', 'Ricardo Güiraldes']),
(9, 'Argentina', '¿Quién escribió «Rayuela»?', 'Julio Cortázar', array['Jorge Luis Borges', 'Ernesto Sabato', 'Adolfo Bioy Casares']),
(10, 'Argentina', '¿Quién escribió «El Aleph»?', 'Jorge Luis Borges', array['Julio Cortázar', 'Roberto Arlt', 'Manuel Puig']),
(11, 'Argentina', '¿Quién escribió «El túnel»?', 'Ernesto Sabato', array['Adolfo Bioy Casares', 'Leopoldo Marechal', 'Roberto Arlt']),
(12, 'Argentina', '¿Qué dibujante creó a Mafalda?', 'Quino', array['Fontanarrosa', 'Caloi', 'Maitena']),
(13, 'Argentina', '¿Qué dibujante creó a Inodoro Pereyra?', 'Fontanarrosa', array['Quino', 'Caloi', 'Landrú']),
(14, 'Argentina', '¿Qué dibujante creó a Clemente?', 'Caloi', array['Quino', 'Fontanarrosa', 'Dante Quinterno']),
(15, 'Argentina', '¿Cómo se llama el perro de Inodoro Pereyra?', 'Mendieta', array['Diógenes', 'Clemente', 'Gaturro']),
(16, 'Argentina', '¿Cuál es la flor nacional de la Argentina?', 'El ceibo', array['El jacarandá', 'El lapacho', 'El girasol']),
(17, 'Argentina', '¿Cuál es el ave nacional de la Argentina?', 'El hornero', array['El cóndor', 'El tero', 'El chajá']),
(18, 'Argentina', '¿Quién compuso la música del Himno Nacional Argentino?', 'Blas Parera', array['Vicente López y Planes', 'Alberto Williams', 'Alberto Ginastera']),
(19, 'Argentina', '¿Quién escribió la letra del Himno Nacional Argentino?', 'Vicente López y Planes', array['Blas Parera', 'Esteban de Luca', 'Bartolomé Mitre']),
(20, 'Argentina', '¿Cuál es la capital de la provincia de Chubut?', 'Rawson', array['Trelew', 'Comodoro Rivadavia', 'Puerto Madryn']),
(21, 'Argentina', '¿Cuál es la capital de la provincia de Entre Ríos?', 'Paraná', array['Concordia', 'Gualeguaychú', 'Concepción del Uruguay']),
(22, 'Argentina', '¿Cuál es la capital de la provincia de Río Negro?', 'Viedma', array['Bariloche', 'General Roca', 'Cipolletti']),
(23, 'Argentina', '¿Cuál es la capital de la provincia de La Pampa?', 'Santa Rosa', array['General Pico', 'Toay', 'Realicó']),
(24, 'Argentina', '¿Cuál es la capital de la provincia del Chaco?', 'Resistencia', array['Formosa', 'Sáenz Peña', 'Corrientes']),
(25, 'Argentina', '¿Cuál es la capital de la provincia de Misiones?', 'Posadas', array['Oberá', 'Eldorado', 'Puerto Iguazú']),
(26, 'Argentina', '¿Cuántas provincias tiene la Argentina?', '23', array['22', '24', '21']),
(27, 'Argentina', '¿En qué provincia está la Quebrada de Humahuaca?', 'Jujuy', array['Salta', 'Catamarca', 'Tucumán']),
(28, 'Argentina', '¿En qué provincia está el Valle de la Luna (Ischigualasto)?', 'San Juan', array['La Rioja', 'Mendoza', 'San Luis']),
(29, 'Argentina', '¿En qué provincia está el parque nacional Talampaya?', 'La Rioja', array['San Juan', 'Catamarca', 'Córdoba']),
(30, 'Argentina', '¿En qué provincia está la península Valdés?', 'Chubut', array['Río Negro', 'Santa Cruz', 'Buenos Aires']),
(31, 'Argentina', '¿Qué animal es típico de ver en la península Valdés entre el invierno y la primavera?', 'La ballena franca austral', array['El oso polar', 'La morsa', 'El manatí']),
(32, 'Argentina', '¿Qué se festeja el 25 de mayo en la Argentina?', 'La formación del Primer Gobierno Patrio', array['La declaración de la independencia', 'El Día de la Bandera', 'El Día del Trabajador']),
(33, 'Argentina', '¿Qué día se celebra el Día de la Bandera en la Argentina?', '20 de junio', array['9 de julio', '25 de mayo', '17 de agosto']),
(34, 'Argentina', '¿Quién presidió la Primera Junta de 1810?', 'Cornelio Saavedra', array['Mariano Moreno', 'Manuel Belgrano', 'Juan José Paso']),
(35, 'Argentina', '¿Qué cordillera cruzó San Martín para liberar Chile?', 'Los Andes', array['Los Alpes', 'Los Apalaches', 'Los Pirineos']),
(36, 'Argentina', '¿Qué bebida se toma con bombilla?', 'El mate', array['El vino', 'La sidra', 'El café']),
(37, 'Argentina', '¿De qué está hecho principalmente el dulce de leche?', 'Leche y azúcar', array['Leche y miel', 'Crema y chocolate', 'Huevo y azúcar']),
(38, 'Argentina', '¿De qué color son los taxis de la ciudad de Buenos Aires?', 'Negro y amarillo', array['Blanco y rojo', 'Verde y blanco', 'Azul y amarillo']),
(39, 'Argentina', '¿Qué provincia argentina es famosa por la Fiesta de la Vendimia?', 'Mendoza', array['Córdoba', 'Entre Ríos', 'Santa Fe']),
(40, 'Argentina', '¿En qué localidad cordobesa se hace un gran festival de folklore cada enero?', 'Cosquín', array['Villa Carlos Paz', 'La Falda', 'Mina Clavero']),
(41, 'Argentina', '¿Cuál es el pico más alto de la provincia de Córdoba?', 'Champaquí', array['Uritorco', 'Los Gigantes', 'Pan de Azúcar']),
(42, 'Argentina', '¿Qué océano baña la costa argentina?', 'Atlántico', array['Pacífico', 'Índico', 'Ártico']),
(43, 'Argentina', '¿Qué ciudad argentina es conocida como «La Feliz»?', 'Mar del Plata', array['Bariloche', 'Rosario', 'Salta']),
(44, 'Argentina', '¿Qué ciudad argentina es conocida como «La Linda»?', 'Salta', array['Mendoza', 'Paraná', 'Ushuaia']),
(45, 'Argentina', '¿Qué ciudad argentina es conocida como «La Docta»?', 'Córdoba', array['La Plata', 'Rosario', 'Santa Fe']),
(46, 'Argentina', '¿Cómo se llama el teatro de ópera más importante de Buenos Aires?', 'Teatro Colón', array['Teatro Cervantes', 'Teatro San Martín', 'Teatro Ópera']),
(47, 'Argentina', '¿Qué científico argentino ganó el Nobel de Medicina en 1947?', 'Bernardo Houssay', array['Luis Federico Leloir', 'César Milstein', 'René Favaloro']),
(48, 'Argentina', '¿Qué científico argentino ganó el Nobel de Química en 1970?', 'Luis Federico Leloir', array['Bernardo Houssay', 'César Milstein', 'Juan Maldacena']),
(49, 'Argentina', '¿Por qué técnica es famoso el médico argentino René Favaloro?', 'El bypass coronario', array['El trasplante de riñón', 'La vacuna antirrábica', 'La radiografía']),
(50, 'Argentina', '¿Por qué invento es famoso Ladislao Biró, nacido en Hungría y nacionalizado argentino?', 'La birome', array['El lápiz', 'La máquina de escribir', 'El marcador']),
-- Geografía
(51, 'Geografía', '¿Cuál es el río más largo de Europa?', 'Volga', array['Danubio', 'Rin', 'Dniéper']),
(52, 'Geografía', '¿Cuál es el océano más grande del mundo?', 'Pacífico', array['Atlántico', 'Índico', 'Ártico']),
(53, 'Geografía', '¿Cuál es el país con más superficie del mundo?', 'Rusia', array['Canadá', 'China', 'Estados Unidos']),
(54, 'Geografía', '¿Cuál es el país más chico del mundo?', 'Ciudad del Vaticano', array['Mónaco', 'San Marino', 'Liechtenstein']),
(55, 'Geografía', '¿Cuál es la capital de Australia?', 'Canberra', array['Sídney', 'Melbourne', 'Perth']),
(56, 'Geografía', '¿Cuál es la capital de Canadá?', 'Ottawa', array['Toronto', 'Montreal', 'Vancouver']),
(57, 'Geografía', '¿Cuál es la capital de Nueva Zelanda?', 'Wellington', array['Auckland', 'Christchurch', 'Queenstown']),
(58, 'Geografía', '¿Cuál es la capital de Suiza?', 'Berna', array['Zúrich', 'Ginebra', 'Basilea']),
(59, 'Geografía', '¿Cuál es la capital de Turquía?', 'Ankara', array['Estambul', 'Esmirna', 'Antalya']),
(60, 'Geografía', '¿Cuál es la capital de Marruecos?', 'Rabat', array['Casablanca', 'Marrakech', 'Fez']),
(61, 'Geografía', '¿Cuál es la capital de Brasil?', 'Brasilia', array['Río de Janeiro', 'San Pablo', 'Salvador']),
(62, 'Geografía', '¿Cuál es la capital de Portugal?', 'Lisboa', array['Oporto', 'Coímbra', 'Faro']),
(63, 'Geografía', '¿Cuál es la capital de Finlandia?', 'Helsinki', array['Oslo', 'Estocolmo', 'Tallin']),
(64, 'Geografía', '¿Cuál es la capital de Noruega?', 'Oslo', array['Bergen', 'Copenhague', 'Estocolmo']),
(65, 'Geografía', '¿Cuál es la capital de Hungría?', 'Budapest', array['Bucarest', 'Praga', 'Viena']),
(66, 'Geografía', '¿Cuál es la capital de Rumania?', 'Bucarest', array['Budapest', 'Sofía', 'Belgrado']),
(67, 'Geografía', '¿Cuál es la capital de Croacia?', 'Zagreb', array['Split', 'Dubrovnik', 'Liubliana']),
(68, 'Geografía', '¿Cuál es la capital de Vietnam?', 'Hanói', array['Ciudad Ho Chi Minh', 'Bangkok', 'Vientián']),
(69, 'Geografía', '¿Cuál es la capital de Filipinas?', 'Manila', array['Yakarta', 'Kuala Lumpur', 'Cebú']),
(70, 'Geografía', '¿Cuál es la capital de Kenia?', 'Nairobi', array['Mombasa', 'Kampala', 'Adís Abeba']),
(71, 'Geografía', '¿Cuál es la capital de Ecuador?', 'Quito', array['Guayaquil', 'Cuenca', 'Loja']),
(72, 'Geografía', '¿Cuál es la capital de Paraguay?', 'Asunción', array['Ciudad del Este', 'Encarnación', 'Luque']),
(73, 'Geografía', '¿Cuál es la capital de Jamaica?', 'Kingston', array['Nasáu', 'Bridgetown', 'Puerto España']),
(74, 'Geografía', '¿Cuál es la capital de Cuba?', 'La Habana', array['Santiago de Cuba', 'San Juan', 'Santo Domingo']),
(75, 'Geografía', '¿Qué país tiene forma de bota?', 'Italia', array['Grecia', 'Portugal', 'Noruega']),
(76, 'Geografía', '¿En qué país está Machu Picchu?', 'Perú', array['Bolivia', 'Ecuador', 'México']),
(77, 'Geografía', '¿En qué país está la ciudad antigua de Petra?', 'Jordania', array['Egipto', 'Siria', 'Turquía']),
(78, 'Geografía', '¿En qué país está el templo de Angkor Wat?', 'Camboya', array['Tailandia', 'Vietnam', 'India']),
(79, 'Geografía', '¿En qué país está el monte Kilimanjaro?', 'Tanzania', array['Kenia', 'Uganda', 'Etiopía']),
(80, 'Geografía', '¿Entre qué dos países está el monte Everest?', 'Nepal y China', array['India y Pakistán', 'India y Bután', 'China y Mongolia']),
(81, 'Geografía', '¿Cuál es el desierto cálido más grande del mundo?', 'Sahara', array['Gobi', 'Kalahari', 'Atacama']),
(82, 'Geografía', '¿En qué país está la mayor parte del desierto de Atacama?', 'Chile', array['Argentina', 'Perú', 'Bolivia']),
(83, 'Geografía', '¿Qué lago comparten Perú y Bolivia?', 'Titicaca', array['Poopó', 'Maracaibo', 'Nahuel Huapi']),
(84, 'Geografía', '¿Cuál es la isla más grande del mundo?', 'Groenlandia', array['Madagascar', 'Borneo', 'Nueva Guinea']),
(85, 'Geografía', '¿A qué país pertenece la isla de Pascua?', 'Chile', array['Perú', 'Ecuador', 'Francia']),
(86, 'Geografía', '¿A qué país pertenecen las islas Galápagos?', 'Ecuador', array['Colombia', 'Perú', 'Panamá']),
(87, 'Geografía', '¿Qué canal une el mar Mediterráneo con el mar Rojo?', 'El canal de Suez', array['El canal de Panamá', 'El canal de Corinto', 'El canal de Kiel']),
(88, 'Geografía', '¿Qué estrecho separa Europa de África?', 'Gibraltar', array['Bering', 'Magallanes', 'Bósforo']),
(89, 'Geografía', '¿Qué río pasa por París?', 'Sena', array['Támesis', 'Loira', 'Danubio']),
(90, 'Geografía', '¿Qué río pasa por Londres?', 'Támesis', array['Sena', 'Severn', 'Tíber']),
(91, 'Geografía', '¿Qué río pasa por Roma?', 'Tíber', array['Po', 'Arno', 'Sena']),
(92, 'Geografía', '¿Qué río atraviesa Viena y Budapest?', 'Danubio', array['Rin', 'Elba', 'Vístula']),
(93, 'Geografía', '¿Con cuántos países limita la Argentina?', '5', array['4', '6', '7']),
(94, 'Geografía', '¿Cuáles son los dos únicos países de Sudamérica que no tienen salida al mar?', 'Bolivia y Paraguay', array['Bolivia y Uruguay', 'Paraguay y Ecuador', 'Ecuador y Bolivia']),
(95, 'Geografía', '¿Cuál de estos países NO limita con Brasil?', 'Chile', array['Uruguay', 'Perú', 'Colombia']),
(96, 'Geografía', '¿Qué línea imaginaria divide la Tierra en hemisferio norte y hemisferio sur?', 'El ecuador', array['El meridiano de Greenwich', 'El trópico de Cáncer', 'El círculo polar ártico']),
(97, 'Geografía', '¿Qué país europeo está dividido en cantones?', 'Suiza', array['Bélgica', 'Austria', 'Suecia']),
(98, 'Geografía', '¿En qué continente está Madagascar?', 'África', array['Asia', 'Oceanía', 'América']),
(99, 'Geografía', '¿Qué volcán destruyó la ciudad romana de Pompeya?', 'Vesubio', array['Etna', 'Estrómboli', 'Krakatoa']),
(100, 'Geografía', '¿Qué cordillera separa España de Francia?', 'Los Pirineos', array['Los Alpes', 'Los Cárpatos', 'Los Apeninos']),
-- Historia
(101, 'Historia', '¿En qué año llegó Cristóbal Colón a América?', '1492', array['1498', '1510', '1453']),
(102, 'Historia', '¿En qué año cayó el Muro de Berlín?', '1989', array['1991', '1985', '1979']),
(103, 'Historia', '¿En qué año terminó la Segunda Guerra Mundial?', '1945', array['1939', '1943', '1950']),
(104, 'Historia', '¿En qué año empezó la Primera Guerra Mundial?', '1914', array['1918', '1905', '1939']),
(105, 'Historia', '¿En qué año empezó la Revolución francesa?', '1789', array['1776', '1810', '1815']),
(106, 'Historia', '¿En qué año llegó el ser humano a la Luna?', '1969', array['1959', '1972', '1965']),
(107, 'Historia', '¿Quién fue la primera persona en pisar la Luna?', 'Neil Armstrong', array['Buzz Aldrin', 'Yuri Gagarin', 'Michael Collins']),
(108, 'Historia', '¿Quién fue la primera persona en viajar al espacio?', 'Yuri Gagarin', array['Neil Armstrong', 'Alan Shepard', 'Valentina Tereshkova']),
(109, 'Historia', '¿Quién fue la primera mujer en viajar al espacio?', 'Valentina Tereshkova', array['Sally Ride', 'Svetlana Savítskaya', 'Mae Jemison']),
(110, 'Historia', '¿Cómo se llamaba la perra que fue al espacio en 1957?', 'Laika', array['Belka', 'Strelka', 'Lassie']),
(111, 'Historia', '¿Qué barco se hundió en 1912 después de chocar con un iceberg?', 'Titanic', array['Lusitania', 'Britannic', 'Olympic']),
(112, 'Historia', '¿Qué civilización construyó Machu Picchu?', 'Los incas', array['Los mayas', 'Los aztecas', 'Los olmecas']),
(113, 'Historia', '¿Qué civilización construyó Chichén Itzá?', 'Los mayas', array['Los incas', 'Los aztecas', 'Los mapuches']),
(114, 'Historia', '¿Cuál era la capital del Imperio azteca?', 'Tenochtitlan', array['Cusco', 'Tikal', 'Palenque']),
(115, 'Historia', '¿Cuál era la capital del Imperio inca?', 'Cusco', array['Lima', 'Tenochtitlan', 'Quito']),
(116, 'Historia', '¿Quién era la reina de Egipto que tuvo relación con Julio César y Marco Antonio?', 'Cleopatra', array['Nefertiti', 'Hatshepsut', 'Nefertari']),
(117, 'Historia', '¿Qué piedra permitió descifrar los jeroglíficos egipcios?', 'La piedra de Rosetta', array['La piedra filosofal', 'La piedra de Palermo', 'La piedra del Sol']),
(118, 'Historia', '¿Qué mandatario francés fue derrotado en la batalla de Waterloo?', 'Napoleón Bonaparte', array['Luis XIV', 'Luis XVI', 'Carlos de Gaulle']),
(119, 'Historia', '¿En qué isla murió Napoleón Bonaparte?', 'Santa Elena', array['Elba', 'Córcega', 'Malta']),
(120, 'Historia', '¿Quién fue el primer presidente de los Estados Unidos?', 'George Washington', array['Thomas Jefferson', 'Abraham Lincoln', 'Benjamin Franklin']),
(121, 'Historia', '¿Qué presidente gobernaba Estados Unidos durante la Guerra de Secesión?', 'Abraham Lincoln', array['George Washington', 'Theodore Roosevelt', 'Thomas Jefferson']),
(122, 'Historia', '¿Quién pintó el techo de la Capilla Sixtina?', 'Miguel Ángel', array['Leonardo da Vinci', 'Rafael', 'Donatello']),
(123, 'Historia', '¿Quién inventó la imprenta de tipos móviles en Europa?', 'Johannes Gutenberg', array['Galileo Galilei', 'Leonardo da Vinci', 'Isaac Newton']),
(124, 'Historia', '¿Qué expedición completó la primera vuelta al mundo en barco?', 'La de Magallanes y Elcano', array['La de Colón', 'La de Vasco da Gama', 'La de James Cook']),
(125, 'Historia', '¿Quién terminó al mando la primera vuelta al mundo, tras la muerte de Magallanes?', 'Juan Sebastián Elcano', array['Américo Vespucio', 'Hernán Cortés', 'Francisco Pizarro']),
(126, 'Historia', '¿De qué navegante viene el nombre de América?', 'Américo Vespucio', array['Cristóbal Colón', 'Fernando de Magallanes', 'Juan Díaz de Solís']),
(127, 'Historia', '¿Qué imperio tenía su capital en Constantinopla antes de 1453?', 'El bizantino', array['El otomano', 'El persa', 'El mongol']),
(128, 'Historia', '¿Quién fundó el Imperio mongol?', 'Gengis Kan', array['Kublai Kan', 'Atila', 'Tamerlán']),
(129, 'Historia', '¿Quién fue el famoso rey de los hunos?', 'Atila', array['Alarico', 'Gengis Kan', 'Odoacro']),
(130, 'Historia', '¿Qué guerra enfrentó a Atenas y Esparta?', 'La guerra del Peloponeso', array['Las guerras médicas', 'Las guerras púnicas', 'La guerra de los Cien Años']),
(131, 'Historia', '¿Contra qué ciudad peleó Roma en las guerras púnicas?', 'Cartago', array['Atenas', 'Troya', 'Alejandría']),
(132, 'Historia', '¿Qué general cruzó los Alpes con elefantes?', 'Aníbal', array['Julio César', 'Alejandro Magno', 'Escipión']),
(133, 'Historia', '¿Con qué engaño entraron los griegos a Troya, según la leyenda?', 'Un caballo de madera', array['Un túnel', 'Un barco falso', 'Un disfraz de mercaderes']),
(134, 'Historia', '¿Quién fue el primer emperador romano?', 'Augusto', array['Julio César', 'Nerón', 'Calígula']),
(135, 'Historia', '¿Qué idioma hablaban los antiguos romanos?', 'Latín', array['Griego', 'Italiano', 'Etrusco']),
(136, 'Historia', '¿Qué construcción china se levantó para defenderse de invasiones del norte?', 'La Gran Muralla', array['La Ciudad Prohibida', 'El Gran Canal', 'El Templo del Cielo']),
(137, 'Historia', '¿Cómo se llamaba la ruta comercial que unía China con el Mediterráneo?', 'La Ruta de la Seda', array['La Ruta del Oro', 'La Ruta de la Plata', 'El Camino del Inca']),
(138, 'Historia', '¿Qué líder encabezó la independencia de la India con la resistencia pacífica?', 'Mahatma Gandhi', array['Nelson Mandela', 'Dalái lama', 'Rabindranath Tagore']),
(139, 'Historia', '¿Qué líder sudafricano estuvo 27 años preso y después fue presidente?', 'Nelson Mandela', array['Desmond Tutu', 'Steve Biko', 'Frederik de Klerk']),
(140, 'Historia', '¿En qué país nació la Revolución Industrial?', 'Gran Bretaña', array['Francia', 'Alemania', 'Estados Unidos']),
(141, 'Historia', '¿Qué enfermedad causó la gran peste del siglo XIV en Europa?', 'La peste bubónica', array['La viruela', 'El cólera', 'La gripe']),
(142, 'Historia', '¿Qué guerreros japoneses seguían el código bushido?', 'Los samuráis', array['Los ninjas', 'Los vikingos', 'Los hoplitas']),
(143, 'Historia', '¿De qué región venían los vikingos?', 'Escandinavia', array['Península ibérica', 'Balcanes', 'Asia Central']),
(144, 'Historia', '¿Quién dijo «Yo tengo un sueño», el famoso discurso de 1963?', 'Martin Luther King', array['John F. Kennedy', 'Malcolm X', 'Barack Obama']),
(145, 'Historia', '¿Qué libertador da nombre a Bolivia?', 'Simón Bolívar', array['José de San Martín', 'Antonio José de Sucre', 'Bernardo O''Higgins']),
(146, 'Historia', '¿Dónde se abrazaron San Martín y Bolívar en 1822?', 'Guayaquil', array['Lima', 'Quito', 'Bogotá']),
-- Ciencia
(147, 'Ciencia', '¿Cuál es el planeta más grande del sistema solar?', 'Júpiter', array['Saturno', 'Neptuno', 'Urano']),
(148, 'Ciencia', '¿Cuál es el planeta más cercano al Sol?', 'Mercurio', array['Venus', 'Marte', 'La Tierra']),
(149, 'Ciencia', '¿Qué planeta es conocido como «el planeta rojo»?', 'Marte', array['Venus', 'Júpiter', 'Mercurio']),
(150, 'Ciencia', '¿Cuál es el planeta más caliente del sistema solar?', 'Venus', array['Mercurio', 'Marte', 'Júpiter']),
(151, 'Ciencia', '¿Cuántos planetas tiene el sistema solar?', '8', array['9', '7', '10']),
(152, 'Ciencia', '¿Qué es el Sol?', 'Una estrella', array['Un planeta', 'Un cometa', 'Un satélite']),
(153, 'Ciencia', '¿Cuánto tarda aproximadamente la luz del Sol en llegar a la Tierra?', '8 minutos', array['8 segundos', '1 hora', '1 día']),
(154, 'Ciencia', '¿Cuál es el símbolo químico del oro?', 'Au', array['Ag', 'Or', 'Go']),
(155, 'Ciencia', '¿Cuál es el símbolo químico de la plata?', 'Ag', array['Au', 'Pt', 'Pl']),
(156, 'Ciencia', '¿Cuál es el símbolo químico del hierro?', 'Fe', array['Hi', 'Ir', 'Fr']),
(157, 'Ciencia', '¿Cuál es el símbolo químico del sodio?', 'Na', array['So', 'S', 'Sd']),
(158, 'Ciencia', '¿Cuál es el símbolo químico del potasio?', 'K', array['P', 'Po', 'Pt']),
(159, 'Ciencia', '¿Cuál es la fórmula química del agua?', 'H2O', array['CO2', 'O2', 'H2O2']),
(160, 'Ciencia', '¿Qué gas necesitan las plantas para hacer la fotosíntesis?', 'Dióxido de carbono', array['Nitrógeno', 'Helio', 'Metano']),
(161, 'Ciencia', '¿Qué gas es el más abundante en el aire que respiramos?', 'Nitrógeno', array['Oxígeno', 'Dióxido de carbono', 'Argón']),
(162, 'Ciencia', '¿Cuál es el elemento más abundante del universo?', 'Hidrógeno', array['Helio', 'Oxígeno', 'Carbono']),
(163, 'Ciencia', '¿Qué metal es líquido a temperatura ambiente?', 'Mercurio', array['Plomo', 'Estaño', 'Aluminio']),
(164, 'Ciencia', '¿De qué elemento está hecho el diamante?', 'Carbono', array['Silicio', 'Oxígeno', 'Calcio']),
(165, 'Ciencia', '¿Cuál es el hueso más largo del cuerpo humano?', 'El fémur', array['La tibia', 'El húmero', 'El peroné']),
(166, 'Ciencia', '¿Dónde está el hueso más chico del cuerpo humano?', 'En el oído', array['En la nariz', 'En la mano', 'En el pie']),
(167, 'Ciencia', '¿Cuál es el órgano más grande del cuerpo humano?', 'La piel', array['El hígado', 'El cerebro', 'El pulmón']),
(168, 'Ciencia', '¿Cuántos huesos tiene un adulto, aproximadamente?', '206', array['106', '306', '406']),
(169, 'Ciencia', '¿Cuántas cavidades tiene el corazón humano?', '4', array['2', '3', '6']),
(170, 'Ciencia', '¿Qué células transportan el oxígeno en la sangre?', 'Los glóbulos rojos', array['Los glóbulos blancos', 'Las plaquetas', 'Las neuronas']),
(171, 'Ciencia', '¿Qué órgano produce la insulina?', 'El páncreas', array['El hígado', 'El riñón', 'El bazo']),
(172, 'Ciencia', '¿Qué vitamina produce la piel con la luz del sol?', 'Vitamina D', array['Vitamina C', 'Vitamina A', 'Vitamina B12']),
(173, 'Ciencia', '¿Cuántos cromosomas tiene normalmente una célula humana?', '46', array['23', '48', '44']),
(174, 'Ciencia', '¿Quién propuso la teoría de la relatividad?', 'Albert Einstein', array['Isaac Newton', 'Niels Bohr', 'Galileo Galilei']),
(175, 'Ciencia', '¿Quién formuló la ley de la gravitación universal?', 'Isaac Newton', array['Albert Einstein', 'Johannes Kepler', 'Arquímedes']),
(176, 'Ciencia', '¿Quién escribió «El origen de las especies»?', 'Charles Darwin', array['Gregor Mendel', 'Alfred Wallace', 'Louis Pasteur']),
(177, 'Ciencia', '¿Quién descubrió la penicilina?', 'Alexander Fleming', array['Louis Pasteur', 'Robert Koch', 'Edward Jenner']),
(178, 'Ciencia', '¿Quién ganó dos premios Nobel, uno de Física y otro de Química?', 'Marie Curie', array['Albert Einstein', 'Niels Bohr', 'Ernest Rutherford']),
(179, 'Ciencia', '¿Con qué plantas hizo Gregor Mendel sus experimentos de genética?', 'Arvejas', array['Tomates', 'Maíz', 'Rosas']),
(180, 'Ciencia', '¿A cuántos grados Celsius hierve el agua a nivel del mar?', '100', array['90', '120', '80']),
(181, 'Ciencia', '¿En qué unidad se mide la fuerza?', 'Newton', array['Joule', 'Watt', 'Pascal']),
(182, 'Ciencia', '¿En qué unidad se mide la resistencia eléctrica?', 'Ohm', array['Volt', 'Ampere', 'Watt']),
(183, 'Ciencia', '¿Con qué aparato se miden los terremotos?', 'Sismógrafo', array['Barómetro', 'Termómetro', 'Anemómetro']),
(184, 'Ciencia', '¿Qué mide un barómetro?', 'La presión atmosférica', array['La velocidad del viento', 'La humedad', 'La temperatura']),
(185, 'Ciencia', '¿Cuál es el animal más grande del mundo?', 'La ballena azul', array['El elefante africano', 'El tiburón ballena', 'La jirafa']),
(186, 'Ciencia', '¿Cuál es el animal terrestre más rápido?', 'El guepardo', array['El león', 'El galgo', 'El antílope']),
(187, 'Ciencia', '¿Cuántas patas tiene una araña?', '8', array['6', '10', '12']),
(188, 'Ciencia', '¿Cuántas patas tiene un insecto?', '6', array['8', '4', '10']),
(189, 'Ciencia', '¿Cuántos corazones tiene un pulpo?', '3', array['1', '2', '4']),
(190, 'Ciencia', '¿Cuál es el único mamífero capaz de volar de verdad?', 'El murciélago', array['La ardilla voladora', 'El colugo', 'El petauro']),
(191, 'Ciencia', '¿Qué tipo de animal es la ballena?', 'Mamífero', array['Pez', 'Reptil', 'Anfibio']),
(192, 'Ciencia', '¿Cómo se llama el proceso por el que una oruga se transforma en mariposa?', 'Metamorfosis', array['Fotosíntesis', 'Mitosis', 'Ósmosis']),
(193, 'Ciencia', '¿Cuál de estos números es primo?', '97', array['91', '87', '93']),
(194, 'Ciencia', '¿Cuántos lados tiene un heptágono?', '7', array['6', '8', '9']),
(195, 'Ciencia', '¿Cuánto suman los ángulos internos de un triángulo?', '180 grados', array['90 grados', '270 grados', '360 grados']),
(196, 'Ciencia', '¿Cuál es la raíz cuadrada de 144?', '12', array['14', '11', '16']),
-- Deportes
(197, 'Deportes', '¿Cuántos jugadores por equipo hay en la cancha en un partido de fútbol?', '11', array['10', '12', '9']),
(198, 'Deportes', '¿Cuánto dura cada tiempo de un partido de fútbol, sin el agregado?', '45 minutos', array['40 minutos', '50 minutos', '30 minutos']),
(199, 'Deportes', '¿Desde qué distancia se patea un penal en el fútbol 11?', '11 metros', array['9 metros', '12 metros', '10 metros']),
(200, 'Deportes', '¿En qué país se jugó el Mundial de fútbol de 1978?', 'Argentina', array['México', 'España', 'Alemania']),
(201, 'Deportes', '¿En qué país se jugó el Mundial de fútbol de 1986?', 'México', array['Italia', 'España', 'Argentina']),
(202, 'Deportes', '¿A qué selección le ganó la Argentina la final del Mundial de 1978?', 'Países Bajos', array['Alemania', 'Brasil', 'Italia']),
(203, 'Deportes', '¿A qué selección le ganó la Argentina la final del Mundial de 1986?', 'Alemania Federal', array['Inglaterra', 'Bélgica', 'Francia']),
(204, 'Deportes', '¿A qué selección le ganó la Argentina la final del Mundial de 2022?', 'Francia', array['Croacia', 'Países Bajos', 'Brasil']),
(205, 'Deportes', '¿En qué país se jugó el Mundial de fútbol de 2022?', 'Qatar', array['Rusia', 'Emiratos Árabes Unidos', 'Arabia Saudita']),
(206, 'Deportes', '¿Qué país ganó el Mundial de fútbol de 2010?', 'España', array['Países Bajos', 'Alemania', 'Italia']),
(207, 'Deportes', '¿Qué país ganó el Mundial de fútbol de 2014?', 'Alemania', array['Argentina', 'Brasil', 'España']),
(208, 'Deportes', '¿Qué país ganó el Mundial de fútbol de 2018?', 'Francia', array['Croacia', 'Bélgica', 'Inglaterra']),
(209, 'Deportes', '¿Qué país ganó el Mundial de fútbol de 2006?', 'Italia', array['Francia', 'Alemania', 'Portugal']),
(210, 'Deportes', '¿Qué país ganó el primer Mundial de fútbol, en 1930?', 'Uruguay', array['Argentina', 'Brasil', 'Italia']),
(211, 'Deportes', '¿A qué equipo le hizo Maradona el «gol del siglo» en 1986?', 'Inglaterra', array['Alemania Federal', 'Bélgica', 'Italia']),
(212, 'Deportes', '¿Qué director técnico ganó con la Argentina el Mundial de 1978?', 'César Luis Menotti', array['Carlos Bilardo', 'Alfio Basile', 'Lionel Scaloni']),
(213, 'Deportes', '¿Qué director técnico ganó con la Argentina el Mundial de 1986?', 'Carlos Bilardo', array['César Luis Menotti', 'Alfio Basile', 'Marcelo Bielsa']),
(214, 'Deportes', '¿Quién fue el goleador de la Argentina en el Mundial de 1978?', 'Mario Kempes', array['Leopoldo Luque', 'Daniel Bertoni', 'Daniel Passarella']),
(215, 'Deportes', '¿En qué club italiano brilló Diego Maradona?', 'Napoli', array['Juventus', 'Milan', 'Roma']),
(216, 'Deportes', '¿En qué club argentino hizo inferiores Lionel Messi antes de irse a Barcelona?', 'Newell''s Old Boys', array['Rosario Central', 'Boca Juniors', 'River Plate']),
(217, 'Deportes', '¿Cómo se llama el estadio de Boca Juniors conocido como «La Bombonera»?', 'Alberto J. Armando', array['Antonio Vespucio Liberti', 'José Amalfitani', 'Tomás Adolfo Ducó']),
(218, 'Deportes', '¿Cuántos jugadores por equipo hay en la cancha en un partido de básquet?', '5', array['6', '7', '4']),
(219, 'Deportes', '¿Cuántos puntos vale un tiro libre en el básquet?', '1', array['2', '3', 'Medio punto']),
(220, 'Deportes', '¿A qué altura está el aro de básquet?', '3,05 metros', array['2,75 metros', '3,50 metros', '2,90 metros']),
(221, 'Deportes', '¿En qué franquicia de la NBA ganó cuatro anillos Manu Ginóbili?', 'San Antonio Spurs', array['Chicago Bulls', 'Los Angeles Lakers', 'Miami Heat']),
(222, 'Deportes', '¿Con qué equipo ganó Michael Jordan sus seis anillos de la NBA?', 'Chicago Bulls', array['Los Angeles Lakers', 'Washington Wizards', 'Boston Celtics']),
(223, 'Deportes', '¿Qué medalla ganó el básquet masculino argentino en Atenas 2004?', 'Oro', array['Plata', 'Bronce', 'Ninguna']),
(224, 'Deportes', '¿Cuántos jugadores por equipo hay en la cancha en el vóley de sala?', '6', array['5', '7', '8']),
(225, 'Deportes', '¿Cuántos jugadores tiene un equipo de rugby union en la cancha?', '15', array['13', '11', '14']),
(226, 'Deportes', '¿Cuántos puntos vale un try en el rugby union?', '5', array['3', '6', '7']),
(227, 'Deportes', '¿Cómo le dicen a la selección argentina de rugby?', 'Los Pumas', array['Los Teros', 'Los Cóndores', 'Los Leones']),
(228, 'Deportes', '¿Cómo le dicen a la selección argentina femenina de hockey sobre césped?', 'Las Leonas', array['Las Panteras', 'Las Pumas', 'Las Gladiadoras']),
(229, 'Deportes', '¿Cómo le dicen a la selección de rugby de Nueva Zelanda?', 'All Blacks', array['Wallabies', 'Springboks', 'Lions']),
(230, 'Deportes', '¿Cada cuántos años se hacen los Juegos Olímpicos de verano?', '4', array['2', '3', '5']),
(231, 'Deportes', '¿Cuántos anillos tiene el símbolo de los Juegos Olímpicos?', '5', array['4', '6', '7']),
(232, 'Deportes', '¿En qué ciudad se hicieron los primeros Juegos Olímpicos modernos, en 1896?', 'Atenas', array['París', 'Londres', 'Roma']),
(233, 'Deportes', '¿Cuántos metros tiene una pileta olímpica de largo?', '50', array['25', '100', '75']),
(234, 'Deportes', '¿Cuántos kilómetros tiene, redondeando, un maratón?', '42', array['40', '50', '35']),
(235, 'Deportes', '¿Qué atleta jamaiquino fijó el récord de 9,58 segundos en los 100 metros?', 'Usain Bolt', array['Yohan Blake', 'Asafa Powell', 'Carl Lewis']),
(236, 'Deportes', '¿Qué nadador estadounidense ganó ocho medallas de oro en Pekín 2008?', 'Michael Phelps', array['Mark Spitz', 'Ryan Lochte', 'Ian Thorpe']),
(237, 'Deportes', '¿En qué torneo de Grand Slam se juega sobre césped?', 'Wimbledon', array['Roland Garros', 'Abierto de Australia', 'Abierto de Estados Unidos']),
(238, 'Deportes', '¿En qué torneo de Grand Slam se juega sobre polvo de ladrillo?', 'Roland Garros', array['Wimbledon', 'Abierto de Australia', 'Abierto de Estados Unidos']),
(239, 'Deportes', '¿Qué tenista argentino ganó Roland Garros en 1977?', 'Guillermo Vilas', array['José Luis Clerc', 'Gastón Gaudio', 'Juan Martín del Potro']),
(240, 'Deportes', '¿Qué tenista argentino ganó el Abierto de Estados Unidos en 2009?', 'Juan Martín del Potro', array['David Nalbandian', 'Gastón Gaudio', 'Guillermo Coria']),
(241, 'Deportes', '¿Qué argentino ganó cinco campeonatos mundiales de Fórmula 1?', 'Juan Manuel Fangio', array['Carlos Reutemann', 'José Froilán González', 'Oscar Gálvez']),
(242, 'Deportes', '¿Qué significa la bandera a cuadros en el automovilismo?', 'Que terminó la carrera', array['Que hay peligro', 'Que hay que parar en boxes', 'Que empieza la carrera']),
(243, 'Deportes', '¿Con cuántas piezas empieza cada jugador de ajedrez?', '16', array['12', '18', '20']),
(244, 'Deportes', '¿Qué pieza de ajedrez se mueve en forma de L?', 'El caballo', array['El alfil', 'La torre', 'La reina']),
(245, 'Deportes', '¿De qué país es originario el judo?', 'Japón', array['China', 'Corea', 'Tailandia']),
(246, 'Deportes', '¿De qué país es originario el taekwondo?', 'Corea', array['Japón', 'China', 'Vietnam']),
(247, 'Deportes', '¿Cuál es el deporte nacional de la Argentina, por ley?', 'El pato', array['El fútbol', 'El polo', 'El tejo']),
(248, 'Deportes', '¿En qué deporte se destacó Luciana Aymar?', 'Hockey sobre césped', array['Tenis', 'Vóley', 'Natación']),
(249, 'Deportes', '¿Cuánto suma como mucho un solo dardo en el juego de dardos?', '60', array['50', '100', '20']),
(250, 'Deportes', '¿Con cuántas bolas de color numeradas, sin contar la blanca, se juega al pool «bola 8»?', '15', array['8', '10', '16']),
-- Cine
(251, 'Cine', '¿Quién dirigió «Tiburón», «E.T.» y «Jurassic Park»?', 'Steven Spielberg', array['George Lucas', 'James Cameron', 'Ridley Scott']),
(252, 'Cine', '¿Quién dirigió «Titanic» y «Avatar»?', 'James Cameron', array['Steven Spielberg', 'Peter Jackson', 'Christopher Nolan']),
(253, 'Cine', '¿Quién dirigió «Pulp Fiction»?', 'Quentin Tarantino', array['Martin Scorsese', 'Guy Ritchie', 'Francis Ford Coppola']),
(254, 'Cine', '¿Quién dirigió «El Padrino»?', 'Francis Ford Coppola', array['Martin Scorsese', 'Brian De Palma', 'Sergio Leone']),
(255, 'Cine', '¿Quién dirigió «Psicosis» y «Los pájaros»?', 'Alfred Hitchcock', array['Stanley Kubrick', 'Orson Welles', 'Billy Wilder']),
(256, 'Cine', '¿Quién dirigió «El resplandor» y «La naranja mecánica»?', 'Stanley Kubrick', array['Alfred Hitchcock', 'John Carpenter', 'Roman Polanski']),
(257, 'Cine', '¿Quién dirigió «El origen» (Inception) e «Interestelar»?', 'Christopher Nolan', array['Denis Villeneuve', 'David Fincher', 'Ridley Scott']),
(258, 'Cine', '¿Quién dirigió la trilogía de «El señor de los anillos»?', 'Peter Jackson', array['Guillermo del Toro', 'George Lucas', 'Chris Columbus']),
(259, 'Cine', '¿Quién dirigió la película argentina «El secreto de sus ojos»?', 'Juan José Campanella', array['Damián Szifron', 'Fabián Bielinsky', 'Lucrecia Martel']),
(260, 'Cine', '¿Quién dirigió «Relatos salvajes»?', 'Damián Szifron', array['Juan José Campanella', 'Pablo Trapero', 'Santiago Mitre']),
(261, 'Cine', '¿Quién dirigió «Nueve reinas»?', 'Fabián Bielinsky', array['Damián Szifron', 'Carlos Sorín', 'Juan José Campanella']),
(262, 'Cine', '¿Qué película argentina ganó el Óscar a mejor película extranjera en 1986?', 'La historia oficial', array['Camila', 'La tregua', 'Tango']),
(263, 'Cine', '¿Qué película argentina ganó el Óscar a mejor película extranjera en 2010?', 'El secreto de sus ojos', array['Relatos salvajes', 'El hijo de la novia', 'Nueve reinas']),
(264, 'Cine', '¿Quién hizo de Jack Sparrow en «Piratas del Caribe»?', 'Johnny Depp', array['Orlando Bloom', 'Brad Pitt', 'Javier Bardem']),
(265, 'Cine', '¿Quién hizo de Jack en «Titanic»?', 'Leonardo DiCaprio', array['Matt Damon', 'Brad Pitt', 'Billy Zane']),
(266, 'Cine', '¿Quién hizo de Terminator en la película de 1984?', 'Arnold Schwarzenegger', array['Sylvester Stallone', 'Bruce Willis', 'Jean-Claude Van Damme']),
(267, 'Cine', '¿Quién hizo de Rocky Balboa?', 'Sylvester Stallone', array['Arnold Schwarzenegger', 'Robert De Niro', 'Al Pacino']),
(268, 'Cine', '¿Quién hizo de Neo en «Matrix»?', 'Keanu Reeves', array['Will Smith', 'Tom Cruise', 'Laurence Fishburne']),
(269, 'Cine', '¿Quién hizo de Forrest Gump?', 'Tom Hanks', array['Robin Williams', 'Kevin Costner', 'Jim Carrey']),
(270, 'Cine', '¿Quién hizo del Guasón en «Batman: el caballero de la noche» (2008)?', 'Heath Ledger', array['Jack Nicholson', 'Joaquin Phoenix', 'Jared Leto']),
(271, 'Cine', '¿Qué píldora toma Neo en «Matrix» para conocer la verdad?', 'La roja', array['La azul', 'La verde', 'La blanca']),
(272, 'Cine', '¿Cómo se llama el león protagonista de «El rey león»?', 'Simba', array['Mufasa', 'Scar', 'Nala']),
(273, 'Cine', '¿Cómo se llama el villano de «El rey león», tío de Simba?', 'Scar', array['Mufasa', 'Zazú', 'Rafiki']),
(274, 'Cine', '¿Cuál fue el primer largometraje de Pixar?', 'Toy Story', array['Bichos', 'Monsters, Inc.', 'Buscando a Nemo']),
(275, 'Cine', '¿Cómo se llama el vaquero de «Toy Story»?', 'Woody', array['Buzz', 'Andy', 'Rex']),
(276, 'Cine', '¿Qué tipo de pez es Nemo?', 'Pez payaso', array['Pez globo', 'Pez espada', 'Pez dorado']),
(277, 'Cine', '¿Qué quiere ser Remy, la rata de «Ratatouille»?', 'Cocinero', array['Pintor', 'Músico', 'Mago']),
(278, 'Cine', '¿De qué color es Shrek?', 'Verde', array['Azul', 'Marrón', 'Violeta']),
(279, 'Cine', '¿Qué animal acompaña a Shrek en sus aventuras?', 'Un burro', array['Un caballo', 'Un perro', 'Un gallo']),
(280, 'Cine', '¿Quién es el padre de Luke Skywalker?', 'Darth Vader', array['Obi-Wan Kenobi', 'Yoda', 'Han Solo']),
(281, 'Cine', '¿Cómo se llama la nave de Han Solo?', 'Halcón Milenario', array['Enterprise', 'Estrella de la Muerte', 'Nostromo']),
(282, 'Cine', '¿Qué objeto debe destruir Frodo en «El señor de los anillos»?', 'El Anillo Único', array['Una espada', 'Una corona', 'Un espejo']),
(283, 'Cine', '¿Cómo se llama el colegio de magia de Harry Potter?', 'Hogwarts', array['Beauxbatons', 'Durmstrang', 'Azkaban']),
(284, 'Cine', '¿A qué casa pertenece Harry Potter en Hogwarts?', 'Gryffindor', array['Slytherin', 'Ravenclaw', 'Hufflepuff']),
(285, 'Cine', '¿Qué auto se usa como máquina del tiempo en «Volver al futuro»?', 'Un DeLorean', array['Un Ford Mustang', 'Un Cadillac', 'Un Ferrari']),
(286, 'Cine', '¿Cómo se llama el arqueólogo que interpreta Harrison Ford?', 'Indiana Jones', array['Allan Quatermain', 'Han Solo', 'Rick Deckard']),
(287, 'Cine', '¿Con qué sustancia conservan el ADN de los dinosaurios en «Jurassic Park»?', 'Ámbar', array['Hielo', 'Sal', 'Cera']),
(288, 'Cine', '¿En qué ciudad ficticia vive Batman?', 'Ciudad Gótica', array['Metrópolis', 'Springfield', 'Sin City']),
(289, 'Cine', '¿Qué superhéroe es Tony Stark?', 'Iron Man', array['Capitán América', 'Thor', 'Hulk']),
(290, 'Cine', '¿Cómo se llama el martillo de Thor?', 'Mjolnir', array['Gungnir', 'Excalibur', 'Narsil']),
(291, 'Cine', '¿De qué país imaginario es rey Pantera Negra?', 'Wakanda', array['Genosha', 'Latveria', 'Zamunda']),
(292, 'Cine', '¿Qué actor mudo creó el personaje de «Charlot»?', 'Charles Chaplin', array['Buster Keaton', 'Harold Lloyd', 'Stan Laurel']),
(293, 'Cine', '¿Qué película animada japonesa muestra a una nena en una casa de baños para espíritus?', 'El viaje de Chihiro', array['Mi vecino Totoro', 'Ponyo', 'La princesa Mononoke']),
(294, 'Cine', '¿Quién dirigió «El laberinto del fauno»?', 'Guillermo del Toro', array['Alfonso Cuarón', 'Alejandro González Iñárritu', 'Pedro Almodóvar']),
-- Música
(295, 'Música', '¿De qué ciudad inglesa eran Los Beatles?', 'Liverpool', array['Londres', 'Mánchester', 'Birmingham']),
(296, 'Música', '¿Quién era el baterista de Los Beatles?', 'Ringo Starr', array['George Harrison', 'Paul McCartney', 'John Lennon']),
(297, 'Música', '¿Quién fue el cantante de Queen hasta 1991?', 'Freddie Mercury', array['Brian May', 'David Bowie', 'Robert Plant']),
(298, 'Música', '¿Quién canta en los Rolling Stones?', 'Mick Jagger', array['Keith Richards', 'Roger Daltrey', 'Ozzy Osbourne']),
(299, 'Música', '¿Quién cantaba en Nirvana?', 'Kurt Cobain', array['Eddie Vedder', 'Chris Cornell', 'Dave Grohl']),
(300, 'Música', '¿Qué banda grabó «The Dark Side of the Moon»?', 'Pink Floyd', array['Led Zeppelin', 'Genesis', 'Deep Purple']),
(301, 'Música', '¿Qué banda grabó «Stairway to Heaven»?', 'Led Zeppelin', array['Deep Purple', 'Black Sabbath', 'The Who']),
(302, 'Música', '¿Qué banda grabó «Smoke on the Water»?', 'Deep Purple', array['Led Zeppelin', 'AC/DC', 'Kiss']),
(303, 'Música', '¿Qué banda grabó «Enter Sandman»?', 'Metallica', array['Megadeth', 'Iron Maiden', 'Slayer']),
(304, 'Música', '¿Qué banda grabó «Highway to Hell»?', 'AC/DC', array['Kiss', 'Aerosmith', 'Scorpions']),
(305, 'Música', '¿Qué banda grabó «Hotel California»?', 'Eagles', array['Creedence', 'The Doors', 'Fleetwood Mac']),
(306, 'Música', '¿Qué artista grabó el disco «Thriller»?', 'Michael Jackson', array['Prince', 'Stevie Wonder', 'Lionel Richie']),
(307, 'Música', '¿A quién le decían «el Rey del Rock»?', 'Elvis Presley', array['Chuck Berry', 'Jerry Lee Lewis', 'Little Richard']),
(308, 'Música', '¿Qué músico jamaiquino cantaba «No Woman, No Cry»?', 'Bob Marley', array['Peter Tosh', 'Jimmy Cliff', 'Shaggy']),
(309, 'Música', '¿Qué grupo sueco cantaba «Dancing Queen»?', 'ABBA', array['Roxette', 'Ace of Base', 'Europe']),
(310, 'Música', '¿Quién fue el cantante de Soda Stereo?', 'Gustavo Cerati', array['Zeta Bosio', 'Charly Alberti', 'Andrés Calamaro']),
(311, 'Música', '¿Quién fue el cantante de Sumo?', 'Luca Prodan', array['Ricardo Mollo', 'Germán Daffunchio', 'Roberto Pettinato']),
(312, 'Música', '¿Quién fue el cantante de Patricio Rey y sus Redonditos de Ricota?', 'El Indio Solari', array['Skay Beilinson', 'Pappo', 'Ciro Martínez']),
(313, 'Música', '¿Con quién formaba Charly García el dúo Sui Generis?', 'Nito Mestre', array['Luis Alberto Spinetta', 'León Gieco', 'Raúl Porchetto']),
(314, 'Música', '¿Cuál de estas bandas fue de Luis Alberto Spinetta?', 'Almendra', array['Serú Girán', 'Vox Dei', 'Manal']),
(315, 'Música', '¿Qué banda formaron Charly García, David Lebón, Pedro Aznar y Oscar Moro?', 'Serú Girán', array['Sui Generis', 'La Máquina de Hacer Pájaros', 'Pescado Rabioso']),
(316, 'Música', '¿Quién compuso «El amor después del amor»?', 'Fito Páez', array['Charly García', 'Andrés Calamaro', 'Luis Alberto Spinetta']),
(317, 'Música', '¿Quién escribió «Sólo le pido a Dios»?', 'León Gieco', array['Víctor Heredia', 'Fito Páez', 'Facundo Cabral']),
(318, 'Música', '¿A quién le decían «La Negra» en el folklore argentino?', 'Mercedes Sosa', array['Soledad Pastorutti', 'Teresa Parodi', 'Suna Rocha']),
(319, 'Música', '¿Quién compuso la música de «Mi Buenos Aires querido»?', 'Carlos Gardel', array['Roberto Goyeneche', 'Julio Sosa', 'Edmundo Rivero']),
(320, 'Música', '¿Quién compuso «Adiós Nonino»?', 'Astor Piazzolla', array['Aníbal Troilo', 'Osvaldo Pugliese', 'Mariano Mores']),
(321, 'Música', '¿Qué instrumento tocaba Astor Piazzolla?', 'El bandoneón', array['El piano', 'El violín', 'La guitarra']),
(322, 'Música', '¿Quién escribió la canción «Manuelita»?', 'María Elena Walsh', array['Pipo Pescador', 'Violeta Parra', 'Chabuca Granda']),
(323, 'Música', '¿Qué baile nació en el Río de la Plata a fines del siglo XIX?', 'El tango', array['La salsa', 'El flamenco', 'La cumbia']),
(324, 'Música', '¿De qué país es originaria la cumbia?', 'Colombia', array['Argentina', 'México', 'Cuba']),
(325, 'Música', '¿De qué país es típico el flamenco?', 'España', array['Italia', 'Portugal', 'Grecia']),
(326, 'Música', '¿De qué país es típica la samba?', 'Brasil', array['Argentina', 'Cuba', 'Colombia']),
(327, 'Música', '¿De qué género es típico Louis Armstrong?', 'Jazz', array['Rock', 'Reggae', 'Ópera']),
(328, 'Música', '¿Qué instrumento tocaba Louis Armstrong?', 'La trompeta', array['El saxofón', 'El piano', 'El clarinete']),
(329, 'Música', '¿Cuántas cuerdas tiene una guitarra común?', '6', array['5', '7', '4']),
(330, 'Música', '¿Cuántas cuerdas tiene un violín?', '4', array['5', '6', '3']),
(331, 'Música', '¿Cuántas teclas tiene un piano moderno estándar?', '88', array['76', '100', '64']),
(332, 'Música', '¿Cuántas líneas tiene un pentagrama?', '5', array['4', '6', '7']),
(333, 'Música', '¿Qué nota viene después de sol en la escala?', 'La', array['Fa', 'Si', 'Mi']),
(334, 'Música', '¿Qué compositor quedó sordo y aun así escribió su Novena Sinfonía?', 'Ludwig van Beethoven', array['Wolfgang Amadeus Mozart', 'Johann Sebastian Bach', 'Franz Schubert']),
(335, 'Música', '¿Quién compuso «Las cuatro estaciones»?', 'Antonio Vivaldi', array['Johann Sebastian Bach', 'Giuseppe Verdi', 'Joseph Haydn']),
(336, 'Música', '¿Quién compuso la ópera «La flauta mágica»?', 'Wolfgang Amadeus Mozart', array['Ludwig van Beethoven', 'Richard Wagner', 'Giacomo Puccini']),
(337, 'Música', '¿Quién compuso el ballet «El lago de los cisnes»?', 'Piotr Chaikovski', array['Ígor Stravinski', 'Serguéi Prokófiev', 'Frédéric Chopin']),
(338, 'Música', '¿Quién compuso la ópera «Aida»?', 'Giuseppe Verdi', array['Giacomo Puccini', 'Gioachino Rossini', 'Georges Bizet']),
(339, 'Música', '¿A qué familia de instrumentos pertenece el saxofón?', 'Viento', array['Cuerda', 'Percusión', 'Teclado']),
(340, 'Música', '¿Qué instrumento de viento se asocia con Escocia?', 'La gaita', array['El acordeón', 'La quena', 'La armónica']),
(341, 'Música', '¿Cuál de estos instrumentos andinos es de cuerda?', 'El charango', array['La quena', 'El siku', 'El bombo']),
(342, 'Música', '¿Con cuántos músicos cuenta un cuarteto?', '4', array['3', '5', '8']),
-- Cultura general
(343, 'Cultura general', '¿Quién escribió «Don Quijote de la Mancha»?', 'Miguel de Cervantes', array['Lope de Vega', 'Francisco de Quevedo', 'Garcilaso de la Vega']),
(344, 'Cultura general', '¿Quién escribió «Romeo y Julieta»?', 'William Shakespeare', array['Charles Dickens', 'Oscar Wilde', 'Molière']),
(345, 'Cultura general', '¿Quién escribió «Cien años de soledad»?', 'Gabriel García Márquez', array['Mario Vargas Llosa', 'Julio Cortázar', 'Carlos Fuentes']),
(346, 'Cultura general', '¿Quién escribió «Veinte poemas de amor y una canción desesperada»?', 'Pablo Neruda', array['Gabriela Mistral', 'Mario Benedetti', 'César Vallejo']),
(347, 'Cultura general', '¿Quién escribió «La Odisea»?', 'Homero', array['Virgilio', 'Sófocles', 'Platón']),
(348, 'Cultura general', '¿Quién escribió «La metamorfosis», donde un hombre despierta convertido en insecto?', 'Franz Kafka', array['Albert Camus', 'Hermann Hesse', 'Thomas Mann']),
(349, 'Cultura general', '¿Quién escribió «1984»?', 'George Orwell', array['Aldous Huxley', 'Ray Bradbury', 'Isaac Asimov']),
(350, 'Cultura general', '¿Quién escribió «El principito»?', 'Antoine de Saint-Exupéry', array['Julio Verne', 'Victor Hugo', 'Alejandro Dumas']),
(351, 'Cultura general', '¿Quién escribió «La vuelta al mundo en ochenta días»?', 'Julio Verne', array['Emilio Salgari', 'H. G. Wells', 'Mark Twain']),
(352, 'Cultura general', '¿Quién escribió «Drácula»?', 'Bram Stoker', array['Mary Shelley', 'Edgar Allan Poe', 'Robert Louis Stevenson']),
(353, 'Cultura general', '¿Quién escribió «Frankenstein»?', 'Mary Shelley', array['Bram Stoker', 'Jane Austen', 'Agatha Christie']),
(354, 'Cultura general', '¿Qué detective creó Arthur Conan Doyle?', 'Sherlock Holmes', array['Hércules Poirot', 'Philip Marlowe', 'Auguste Dupin']),
(355, 'Cultura general', '¿Qué escritora creó al detective Hércules Poirot?', 'Agatha Christie', array['Patricia Highsmith', 'Virginia Woolf', 'Jane Austen']),
(356, 'Cultura general', '¿Quién pintó «La Gioconda»?', 'Leonardo da Vinci', array['Miguel Ángel', 'Rafael', 'Sandro Botticelli']),
(357, 'Cultura general', '¿En qué museo está «La Gioconda»?', 'Louvre', array['Museo del Prado', 'Museo Británico', 'Galería Uffizi']),
(358, 'Cultura general', '¿Quién pintó el «Guernica»?', 'Pablo Picasso', array['Salvador Dalí', 'Joan Miró', 'Diego Velázquez']),
(359, 'Cultura general', '¿Quién pintó «La noche estrellada»?', 'Vincent van Gogh', array['Claude Monet', 'Paul Gauguin', 'Paul Cézanne']),
(360, 'Cultura general', '¿Quién pintó «La persistencia de la memoria», la de los relojes derretidos?', 'Salvador Dalí', array['René Magritte', 'Joan Miró', 'Pablo Picasso']),
(361, 'Cultura general', '¿Quién pintó «Las meninas»?', 'Diego Velázquez', array['Francisco de Goya', 'El Greco', 'Pablo Picasso']),
(362, 'Cultura general', '¿Quién pintó «El grito»?', 'Edvard Munch', array['Gustav Klimt', 'Vincent van Gogh', 'Paul Klee']),
(363, 'Cultura general', '¿Qué pintora mexicana es famosa por sus autorretratos?', 'Frida Kahlo', array['Remedios Varo', 'Leonora Carrington', 'Tamara de Lempicka']),
(364, 'Cultura general', '¿En qué ciudad está la Torre Eiffel?', 'París', array['Lyon', 'Bruselas', 'Marsella']),
(365, 'Cultura general', '¿En qué ciudad está la Sagrada Familia?', 'Barcelona', array['Madrid', 'Sevilla', 'Valencia']),
(366, 'Cultura general', '¿Qué arquitecto diseñó la Sagrada Familia, en Barcelona?', 'Antoni Gaudí', array['Le Corbusier', 'Santiago Calatrava', 'Frank Gehry']),
(367, 'Cultura general', '¿En qué ciudad está el Coliseo?', 'Roma', array['Atenas', 'Nápoles', 'Milán']),
(368, 'Cultura general', '¿En qué ciudad está la Estatua de la Libertad?', 'Nueva York', array['Washington', 'Filadelfia', 'Boston']),
(369, 'Cultura general', '¿En qué ciudad está el Cristo Redentor del cerro Corcovado?', 'Río de Janeiro', array['San Pablo', 'Salvador', 'Lisboa']),
(370, 'Cultura general', '¿Qué dios griego era el rey del Olimpo?', 'Zeus', array['Poseidón', 'Hades', 'Apolo']),
(371, 'Cultura general', '¿Qué dios griego gobernaba los mares?', 'Poseidón', array['Zeus', 'Ares', 'Hermes']),
(372, 'Cultura general', '¿Cómo se llamaba el mensajero de los dioses griegos, con alas en las sandalias?', 'Hermes', array['Apolo', 'Hefesto', 'Dioniso']),
(373, 'Cultura general', '¿Qué ser de la mitología griega tenía serpientes en lugar de pelo?', 'Medusa', array['La Esfinge', 'Circe', 'La Quimera']),
(374, 'Cultura general', '¿Qué monstruo vivía en el laberinto de Creta?', 'El Minotauro', array['El Cíclope', 'La Hidra', 'El Cerbero']),
(375, 'Cultura general', '¿Cuál era el punto débil de Aquiles?', 'El talón', array['El codo', 'La rodilla', 'El ojo']),
(376, 'Cultura general', '¿Cuántos colores se suelen nombrar en el arcoíris?', '7', array['6', '8', '5']),
(377, 'Cultura general', '¿Qué color se obtiene al mezclar pintura azul y amarilla?', 'Verde', array['Violeta', 'Naranja', 'Marrón']),
(378, 'Cultura general', '¿Cuántos minutos tiene un día?', '1440', array['1240', '1600', '2400']),
(379, 'Cultura general', '¿Cuántos días tiene un año bisiesto?', '366', array['365', '364', '367']),
(380, 'Cultura general', '¿Cuánto vale la L en números romanos?', '50', array['100', '500', '5']),
(381, 'Cultura general', '¿Cuánto vale la D en números romanos?', '500', array['50', '100', '1000']),
(382, 'Cultura general', '¿Cuántos segundos tiene una hora?', '3600', array['360', '6000', '1800']),
(383, 'Cultura general', '¿Cuántas cartas tiene un mazo de póker, sin los comodines?', '52', array['48', '54', '40']),
(384, 'Cultura general', '¿Con cuántas cartas se juega al truco argentino?', '40', array['48', '50', '52']),
(385, 'Cultura general', '¿Qué carta es la más alta en el truco argentino?', 'El ancho de espada', array['El ancho de basto', 'El siete de espada', 'El siete de oro']),
(386, 'Cultura general', '¿Cuántos puntos suma como mucho el envido, sin flor?', '33', array['30', '31', '40']),
(387, 'Cultura general', '¿Cuál es el ingrediente principal del guacamole?', 'La palta', array['El tomate', 'El pepino', 'La arveja']),
(388, 'Cultura general', '¿Con qué se hace el hummus?', 'Garbanzos', array['Lentejas', 'Porotos negros', 'Arvejas']),
(389, 'Cultura general', '¿De qué país es originaria la paella?', 'España', array['Italia', 'Portugal', 'México']),
(390, 'Cultura general', '¿De qué país es típico el sushi?', 'Japón', array['China', 'Corea', 'Tailandia']),
(391, 'Cultura general', '¿De qué flor sale el azafrán?', 'Del crocus', array['De la rosa', 'Del girasol', 'De la amapola']),
(392, 'Cultura general', '¿Qué fruto seco se usa para hacer mazapán?', 'La almendra', array['La nuez', 'El maní', 'La avellana']),
(393, 'Cultura general', '¿Cómo se llama el arte japonés de doblar papel?', 'Origami', array['Ikebana', 'Bonsái', 'Haiku']),
(394, 'Cultura general', '¿Qué estudia la entomología?', 'Los insectos', array['Las palabras', 'Los huesos', 'Las estrellas']),
(395, 'Cultura general', '¿Qué estudia la ornitología?', 'Las aves', array['Los peces', 'Los hongos', 'Las rocas']),
(396, 'Cultura general', '¿Cómo se llama el miedo a los lugares cerrados?', 'Claustrofobia', array['Agorafobia', 'Acrofobia', 'Aracnofobia']),
(397, 'Cultura general', '¿Qué idioma se habla principalmente en Brasil?', 'Portugués', array['Español', 'Francés', 'Italiano']),
(398, 'Cultura general', '¿Cuál es la moneda del Reino Unido?', 'La libra esterlina', array['El euro', 'El dólar', 'La corona']),
(399, 'Cultura general', '¿Cuál es la moneda de Japón?', 'El yen', array['El yuan', 'El won', 'El ringgit']),
(400, 'Cultura general', '¿Qué instrumento sirve para orientarse porque apunta al norte?', 'La brújula', array['El sextante', 'El altímetro', 'El cronómetro'])
on conflict (id) do update set tema = excluded.tema, pregunta = excluded.pregunta, correcta = excluded.correcta, otras = excluded.otras;

commit;

notify pgrst, 'reload schema';
select 'El Arcade está listo: ' || count(*) || ' preguntas para la trivia' as resultado from public.arcade_preguntas;
