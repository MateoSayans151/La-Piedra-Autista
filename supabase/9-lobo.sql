-- La Piedra Autista: «Hombre Lobo», el juego del Arcade al que también puede entrar gente de afuera del grupo.
-- Correr DESPUÉS de 6-mundos.sql, en Supabase → SQL Editor → Run. Se puede repetir sin perder nada: ni las estadísticas ni las partidas en curso.
-- No depende de los archivos 7 y 8.
--
-- Cómo se cuida el secreto:
--   · Las tablas están cerradas. Cada celular recibe solo lo que arma `lobo_ver` para esa persona: ahí está decidido todo lo que se puede saber.
--   · Nadie dice en qué sala está ni quién es: sale de su sesión (auth.uid()). Un invitado no puede ni nombrar otra sala.
--   · Para saber si algo cambió se compara la huella de lo que ve CADA UNO. Un contador común delataría que alguien actuó de noche.
--   · De noche no se informa cuántos ya eligieron, y los errores son los mismos para todos los roles.
--   · Un invitado tiene una sesión anónima que no está en piedra_sesiones: ninguna función del grupo le contesta.

begin;

do $$ begin
  if to_regprocedure('public.piedra_yo()') is null then raise exception 'Primero hay que correr los archivos 1 a 6. No se cambió nada.'; end if;
end $$;

-- ---------- Tablas ----------

create table if not exists public.lobo_salas (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,
  creador uuid references public.piedra_integrantes(id) on delete set null,
  anfitrion int not null default 1,          -- el número del jugador que maneja la sala
  fase text not null default 'espera' check (fase in ('espera', 'reparto', 'noche', 'amanecer', 'debate', 'votacion', 'resultado', 'cazador', 'tiro', 'final')),
  paso int not null default 0,               -- sube con cada fase: una elección que llega tarde no cuenta para la siguiente
  ronda int not null default 0,
  partida int not null default 0,
  desde timestamptz not null default now(),
  hasta timestamptz,                         -- cuándo termina la fase (null = no tiene hora)
  resta interval,                            -- en pausa: lo que le quedaba a la fase
  roles jsonb,                               -- el reparto que eligió el anfitrión (null = el sugerido)
  en_juego jsonb,                            -- el reparto de esta partida. Es público: lo secreto es quién tiene cada rol
  seg_noche int not null default 40,
  seg_debate int not null default 180,
  seg_voto int not null default 45,
  revelar bool not null default true,        -- al morir se muestra el rol
  muertos_ven bool not null default false,   -- los muertos ven todos los roles
  tras text,                                 -- qué viene cuando se termina de mostrar lo que pasó: debate | noche | bufon
  cazador int,                               -- el cazador que murió y todavía no disparó
  ultima_muerte int not null default 0,      -- ronda de la última muerte
  ganador text,                              -- pueblo | lobos | bufon | nadie (null en el final = la cortó el anfitrión)
  cronica jsonb not null default '[]',       -- lo que vieron todos
  historia jsonb not null default '[]',      -- lo que pasó cada noche: se muestra recién al final
  creada timestamptz not null default now(),
  vence timestamptz not null default now() + interval '2 hours'
);
create table if not exists public.lobo_jugadores (
  sala uuid not null references public.lobo_salas(id) on delete cascade,
  n int not null,                            -- el orden en que llegó: no dice nada del rol
  uid uuid not null,
  integrante uuid references public.piedra_integrantes(id) on delete set null,   -- null = invitado
  nombre text not null,
  estado text not null default 'esta' check (estado in ('esta', 'salio', 'echado')),
  entro text not null default '',            -- el código con el que entró, para volver con el mismo enlace
  visto timestamptz not null default now(),
  rol text check (rol in ('aldeano', 'lobo', 'vidente', 'medico', 'cazador', 'bruja', 'bufon')),   -- null = mira esta partida
  vivo bool not null default false,
  eleccion int,                              -- a quién eligió en esta fase (0 = nadie)
  listo bool not null default false,
  nota jsonb,                                -- lo que se entera al amanecer
  vistos jsonb not null default '[]',        -- lo que ya sabe la vidente: [[jugador, si es lobo], …]
  cuidado int,                               -- a quién cuidó el médico la noche anterior
  vida bool not null default false,          -- pociones que le quedan a la bruja
  veneno bool not null default false,
  primary key (sala, n)
);
create unique index if not exists lobo_jugadores_uid on public.lobo_jugadores (uid) where estado = 'esta';   -- se juega en una sala por vez
create index if not exists lobo_jugadores_integrante on public.lobo_jugadores (integrante);
create table if not exists public.lobo_intentos (   -- códigos que no existían
  uid uuid not null,
  creado timestamptz not null default now()
);
create index if not exists lobo_intentos_uid on public.lobo_intentos (uid, creado);
create table if not exists public.lobo_estadisticas (   -- solo de integrantes: de los invitados no queda nada
  integrante uuid primary key references public.piedra_integrantes(id) on delete cascade,
  partidas int not null default 0,
  ganadas int not null default 0
);

do $$ declare t text; begin
  foreach t in array array['salas','jugadores','intentos','estadisticas'] loop
    execute format('alter table public.lobo_%s enable row level security', t);
    execute format('revoke all on public.lobo_%s from public, anon, authenticated', t);
  end loop;
end $$;

-- ---------- Cosas sueltas ----------

/* Seis letras y números, sin los que se confunden (0 O 1 I L): 887 millones de códigos, con azar criptográfico */
create or replace function public.lobo_sortear_codigo() returns text
language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare letras constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; b bytea; v text;
begin
  loop
    b := uuid_send(gen_random_uuid());
    select string_agg(substr(letras, get_byte(b, i) % 31 + 1, 1), '') into v from generate_series(0, 5) i;
    exit when not exists (select 1 from lobo_salas where codigo = v);
  end loop;
  return v;
end $$;

/* El reparto sugerido según cuántos son. Lo que falta para completar son aldeanos. */
create or replace function public.lobo_reparto(p_cuantos int) returns jsonb
language sql immutable set search_path = pg_catalog as $$
  select jsonb_build_object('lobo', case when p_cuantos < 7 then 1 when p_cuantos < 11 then 2 when p_cuantos < 15 then 3 else 4 end,
    'vidente', 1, 'medico', 1, 'cazador', (p_cuantos >= 8)::int, 'bruja', (p_cuantos >= 10)::int, 'bufon', (p_cuantos >= 13)::int)
$$;

create or replace function public.lobo_gano(p_rol text, p_ganador text) returns bool
language sql immutable set search_path = pg_catalog as $$
  select coalesce(case p_ganador when 'lobos' then p_rol = 'lobo' when 'bufon' then p_rol = 'bufon' when 'pueblo' then p_rol not in ('lobo', 'bufon') end, false)
$$;

/* Borra las salas vencidas, con sus invitados. Se llama al crear y al entrar. */
create or replace function public.lobo_limpiar() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from lobo_salas where vence < now();
  delete from lobo_intentos where creado < now() - interval '10 minutes';
end $$;

/* Mi lugar en la sala en la que estoy. Es la única forma de llegar a una sala. */
create or replace function public.lobo_yo() returns public.lobo_jugadores
language sql stable security definer set search_path = public, pg_temp as $$
  select j.* from lobo_jugadores j join lobo_salas s on s.id = j.sala where j.uid = auth.uid() and j.estado = 'esta' and s.vence > now()
$$;

-- ---------- Lo que ve cada uno ----------

/* TODO lo que recibe un celular sale de acá. Antes de agregar algo: ¿lo puede saber esta persona, en esta fase? */
create or replace function public.lobo_ver(p_sala uuid, p_n int) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare s lobo_salas; yo lobo_jugadores; jugando bool; todo bool; v jsonb;
begin
  select * into s from lobo_salas where id = p_sala;
  select * into yo from lobo_jugadores where sala = p_sala and n = p_n;
  jugando := s.fase not in ('espera', 'final');
  -- Ve todos los roles: al final, cualquiera; antes, solo quien jugaba y murió, y si el anfitrión lo permitió al armar la sala
  todo := s.fase = 'final' or (jugando and s.muertos_ven and yo.rol is not null and not yo.vivo);

  v := jsonb_build_object(
    'sala', jsonb_build_object('codigo', s.codigo, 'entro', yo.entro, 'fase', s.fase, 'paso', s.paso, 'ronda', s.ronda, 'partida', s.partida, 'anfitrion', s.anfitrion,
      'desde', floor(extract(epoch from s.desde) * 1000), 'hasta', floor(extract(epoch from s.hasta) * 1000), 'resta', ceil(extract(epoch from s.resta)),
      'roles', case when s.fase = 'espera' then s.roles else s.en_juego end,
      'seg_noche', s.seg_noche, 'seg_debate', s.seg_debate, 'seg_voto', s.seg_voto, 'revelar', s.revelar, 'muertos_ven', s.muertos_ven),
    'jugadores', (select jsonb_agg(jsonb_build_object('n', j.n, 'nombre', j.nombre, 'invitado', j.integrante is null, 'vivo', j.vivo, 'juega', j.rol is not null,
        'esta', j.estado = 'esta', 'conectado', j.estado = 'esta' and j.visto > now() - interval '45 seconds')
        || case when j.rol is not null and s.fase <> 'espera' and (todo or (s.revelar and not j.vivo)) then jsonb_build_object('rol', j.rol) else '{}' end
        order by j.n) from lobo_jugadores j where j.sala = p_sala and (j.estado = 'esta' or (s.fase <> 'espera' and j.rol is not null))),
    'yo', jsonb_build_object('n', yo.n, 'eleccion', yo.eleccion, 'listo', yo.listo),
    'cronica', s.cronica);

  if s.fase <> 'espera' and yo.rol is not null then
    v := jsonb_set(v, '{yo}', v->'yo' || jsonb_build_object('rol', yo.rol)
      || case yo.rol
        -- Los lobos se conocen, y de noche ven a quién apunta cada compañero
        when 'lobo' then jsonb_build_object('lobos', (select jsonb_agg(jsonb_build_array(j.n, case when s.fase = 'noche' and yo.vivo and j.vivo then j.eleccion end) order by j.n)
          from lobo_jugadores j where j.sala = p_sala and j.rol = 'lobo' and j.n <> yo.n))
        when 'vidente' then jsonb_build_object('vistos', yo.vistos)
        when 'medico' then jsonb_build_object('cuidado', yo.cuidado)
        when 'bruja' then jsonb_build_object('vida', yo.vida, 'veneno', yo.veneno)
        else '{}' end
      -- Lo que se enteró esta noche. Se ve recién al amanecer, así ninguna pantalla cambia durante la noche
      || case when s.fase in ('amanecer', 'debate', 'votacion', 'cazador', 'tiro', 'resultado') then jsonb_build_object('nota', yo.nota) else '{}' end);
  end if;
  -- De día se puede contar cuántos están listos. De noche no.
  if s.fase in ('reparto', 'debate', 'votacion') then
    v := v || jsonb_build_object('listos', (select count(*) from lobo_jugadores where sala = p_sala and vivo and listo));
  end if;
  -- El cazador que dispara es público: ya murió y todos esperan
  if s.fase in ('cazador', 'tiro') then v := v || jsonb_build_object('cazador', s.cazador); end if;
  if todo then v := v || jsonb_build_object('historia', s.historia); end if;
  if s.fase = 'final' then v := v || jsonb_build_object('ganador', s.ganador); end if;
  return v;
end $$;

-- ---------- El motor. Todo lo de acá se llama con la sala bloqueada ----------

create or replace function public.lobo_a_fase(p_sala uuid, p_fase text, p_segundos numeric) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update lobo_salas set fase = p_fase, paso = paso + 1, desde = clock_timestamp(), resta = null,
    hasta = clock_timestamp() + make_interval(secs => p_segundos), vence = clock_timestamp() + interval '2 hours' where id = p_sala;
  update lobo_jugadores set eleccion = null, listo = false where sala = p_sala;
end $$;

/* Quién ganó, mirando los que quedan vivos. null = se sigue jugando. */
create or replace function public.lobo_hay_ganador(p_sala uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case when vivos = 0 then 'nadie' when lobos = 0 then 'pueblo' when lobos * 2 >= vivos then 'lobos' end
  from (select count(*) as vivos, count(*) filter (where rol = 'lobo') as lobos from lobo_jugadores where sala = p_sala and vivo) x
$$;

create or replace function public.lobo_final(p_sala uuid, p_ganador text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform lobo_a_fase(p_sala, 'final', 0);
  update lobo_salas set hasta = null, ganador = p_ganador, cazador = null, tras = null where id = p_sala;
  if p_ganador is null then return; end if;   -- la cortaron: no cuenta
  insert into lobo_estadisticas as e (integrante, partidas, ganadas)
    select integrante, 1, (estado = 'esta' and lobo_gano(rol, p_ganador))::int from lobo_jugadores where sala = p_sala and rol is not null and integrante is not null
    on conflict (integrante) do update set partidas = e.partidas + 1, ganadas = e.ganadas + excluded.ganadas;
end $$;

create or replace function public.lobo_matar(p_sala uuid, p_quienes int[]) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if cardinality(p_quienes) = 0 then return; end if;
  update lobo_jugadores set vivo = false where sala = p_sala and n = any(p_quienes);
  update lobo_salas set ultima_muerte = ronda,
    cazador = (select n from lobo_jugadores where sala = p_sala and n = any(p_quienes) and rol = 'cazador') where id = p_sala;
end $$;

create or replace function public.lobo_anotar(p_sala uuid, p_que jsonb) returns void
language sql security definer set search_path = public, pg_temp as $$ update lobo_salas set cronica = cronica || jsonb_build_array(p_que) where id = p_sala $$;

create or replace function public.lobo_resolver_noche(p_sala uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare s lobo_salas; v_ataque int; v_medico int; b lobo_jugadores; v_vida bool; v_veneno int; v_mirada int; v_lobo bool; v_muertos int[];
begin
  select * into s from lobo_salas where id = p_sala;
  -- A quien ya no está no se lo puede elegir
  update lobo_jugadores j set eleccion = null where j.sala = p_sala and j.eleccion > 0
    and not exists (select 1 from lobo_jugadores o where o.sala = p_sala and o.n = j.eleccion and o.vivo);
  -- Va por quien más lobos eligieron. Si empatan, se sortea entre esos.
  select eleccion into v_ataque from lobo_jugadores where sala = p_sala and vivo and rol = 'lobo' and eleccion > 0
    group by eleccion order by count(*) desc, gen_random_uuid() limit 1;
  select eleccion into v_medico from lobo_jugadores where sala = p_sala and vivo and rol = 'medico' and eleccion > 0;
  select * into b from lobo_jugadores where sala = p_sala and vivo and rol = 'bruja';
  v_vida := coalesce(b.vida and b.eleccion = b.n, false);
  v_veneno := case when b.veneno and b.eleccion > 0 and b.eleccion <> b.n then b.eleccion end;
  select eleccion into v_mirada from lobo_jugadores where sala = p_sala and vivo and rol = 'vidente' and eleccion > 0;
  select rol = 'lobo' into v_lobo from lobo_jugadores where sala = p_sala and n = v_mirada;
  -- El médico y la poción de vida frenan a los lobos, no al veneno
  v_muertos := array(select distinct x from unnest(array[case when v_ataque is distinct from v_medico and not v_vida then v_ataque end, v_veneno]) x where x is not null order by x);

  update lobo_jugadores set nota = case
      when rol = 'lobo' then jsonb_build_object('que', 'ataque', 'n', v_ataque)
      when rol = 'vidente' then jsonb_build_object('que', 'mirada', 'n', v_mirada, 'lobo', v_lobo)
      when rol = 'medico' then jsonb_build_object('que', 'cuidado', 'n', v_medico)
      when rol = 'bruja' then jsonb_build_object('que', case when v_vida then 'vida' else 'veneno' end, 'n', case when v_vida then n else v_veneno end)
      else jsonb_build_object('que', 'sospecha', 'n', nullif(eleccion, 0)) end,
    vistos = case when rol = 'vidente' and v_mirada is not null then vistos || jsonb_build_array(jsonb_build_array(v_mirada, v_lobo)) else vistos end,
    cuidado = case when rol = 'medico' then v_medico end,
    vida = vida and not (rol = 'bruja' and v_vida),
    veneno = veneno and not (rol = 'bruja' and v_veneno is not null)
    where sala = p_sala and vivo;

  update lobo_salas set tras = 'debate', historia = historia || jsonb_build_array(jsonb_build_object('r', s.ronda, 'ataque', v_ataque,
      'lobos', (select coalesce(jsonb_agg(jsonb_build_array(n, eleccion) order by n), '[]') from lobo_jugadores where sala = p_sala and vivo and rol = 'lobo' and eleccion > 0),
      'medico', v_medico, 'mirada', v_mirada, 'es_lobo', v_lobo, 'vida', v_vida, 'veneno', v_veneno, 'muertos', to_jsonb(v_muertos),
      'sospechas', (select coalesce(jsonb_agg(jsonb_build_array(n, eleccion) order by n), '[]') from lobo_jugadores
        where sala = p_sala and vivo and rol in ('aldeano', 'cazador', 'bufon') and eleccion > 0))) where id = p_sala;
  -- La crónica no dice de qué murió cada uno
  perform lobo_anotar(p_sala, jsonb_build_object('que', 'noche', 'r', s.ronda, 'muertos', to_jsonb(v_muertos)));
  perform lobo_matar(p_sala, v_muertos);
end $$;

/* Se va quien tenga más votos que cualquier otro y que «Nadie». Con empate no se va nadie. */
create or replace function public.lobo_resolver_voto(p_sala uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare s lobo_salas; v_max int; v_cuantos int; v_fuera int;
begin
  select * into s from lobo_salas where id = p_sala;
  update lobo_jugadores j set eleccion = null where j.sala = p_sala and j.eleccion > 0
    and not exists (select 1 from lobo_jugadores o where o.sala = p_sala and o.n = j.eleccion and o.vivo);
  with c as (select eleccion as x, count(*) as votos from lobo_jugadores where sala = p_sala and vivo and eleccion is not null group by eleccion),
    m as (select max(votos) as tope from c)
  select m.tope, count(*), min(c.x) into v_max, v_cuantos, v_fuera from c, m where c.votos = m.tope group by m.tope;
  v_fuera := case when v_cuantos = 1 then v_fuera else 0 end;   -- 0: ganó «Nadie» o empataron
  perform lobo_anotar(p_sala, jsonb_build_object('que', 'voto', 'r', s.ronda, 'n', coalesce(v_fuera, 0), 'empate', coalesce(v_cuantos > 1, false),
    'votos', (select coalesce(jsonb_agg(jsonb_build_array(n, eleccion) order by n), '[]') from lobo_jugadores where sala = p_sala and vivo and eleccion is not null)));
  update lobo_salas set tras = case when exists (select 1 from lobo_jugadores where sala = p_sala and n = v_fuera and rol = 'bufon') then 'bufon' else 'noche' end where id = p_sala;
  if v_fuera > 0 then perform lobo_matar(p_sala, array[v_fuera]); end if;
end $$;

/* Pasa a la fase siguiente */
create or replace function public.lobo_avanzar(p_sala uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare s lobo_salas; v_tiro int; v_ganador text;
begin
  select * into s from lobo_salas where id = p_sala;
  case s.fase
    when 'reparto' then
      update lobo_salas set ronda = 1 where id = p_sala;
      perform lobo_a_fase(p_sala, 'noche', s.seg_noche);
    when 'noche' then
      perform lobo_resolver_noche(p_sala);
      perform lobo_a_fase(p_sala, 'amanecer', 12);
    when 'debate' then perform lobo_a_fase(p_sala, 'votacion', s.seg_voto);
    when 'votacion' then
      perform lobo_resolver_voto(p_sala);
      perform lobo_a_fase(p_sala, 'resultado', 14);
    when 'cazador' then
      select o.n into v_tiro from lobo_jugadores j join lobo_jugadores o on o.sala = j.sala and o.n = j.eleccion and o.vivo where j.sala = p_sala and j.n = s.cazador and j.estado = 'esta';
      perform lobo_anotar(p_sala, jsonb_build_object('que', 'tiro', 'r', s.ronda, 'de', s.cazador, 'n', coalesce(v_tiro, 0)));
      if v_tiro is not null then
        update lobo_jugadores set vivo = false where sala = p_sala and n = v_tiro;
        update lobo_salas set ultima_muerte = s.ronda where id = p_sala;
      end if;
      perform lobo_a_fase(p_sala, 'tiro', 9);
    when 'amanecer', 'resultado', 'tiro' then
      if s.tras = 'bufon' then perform lobo_final(p_sala, 'bufon'); return; end if;
      -- El cazador dispara antes de contar quién ganó
      if s.cazador is not null and s.fase <> 'tiro' then perform lobo_a_fase(p_sala, 'cazador', 30); return; end if;
      update lobo_salas set cazador = null where id = p_sala;
      v_ganador := lobo_hay_ganador(p_sala);
      -- Tres rondas enteras sin que muera nadie: empate. Así una partida siempre termina, aunque todos se hayan ido.
      if v_ganador is null and s.tras = 'noche' and s.ronda - s.ultima_muerte >= 3 then v_ganador := 'nadie'; end if;
      if v_ganador is not null then perform lobo_final(p_sala, v_ganador); return; end if;
      if s.tras = 'debate' then perform lobo_a_fase(p_sala, 'debate', s.seg_debate);
      else
        update lobo_salas set ronda = s.ronda + 1 where id = p_sala;
        perform lobo_a_fase(p_sala, 'noche', s.seg_noche);
      end if;
    else null;
  end case;
end $$;

/* Si ya eligieron todos los que están, no hace falta esperar la hora. A quien se le apagó el celular no se lo espera. */
create or replace function public.lobo_apurar(p_sala uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare s lobo_salas; v_faltan int; v_listos int; v_vivos int; v_hasta timestamptz;
begin
  select * into s from lobo_salas where id = p_sala;
  if s.resta is not null or s.hasta is null then return; end if;
  select count(*) filter (where not listo and visto > now() - interval '45 seconds'), count(*) filter (where listo), count(*)
    into v_faltan, v_listos, v_vivos from lobo_jugadores where sala = p_sala and vivo;
  if s.fase = 'noche' and v_faltan = 0 then
    -- Nunca antes de la mitad de la noche, y unos segundos después del último toque
    v_hasta := greatest(s.desde + make_interval(secs => greatest(15, s.seg_noche / 2)), clock_timestamp() + make_interval(secs => 2 + random() * 3));
  elsif s.fase in ('reparto', 'votacion') and v_faltan = 0 or s.fase = 'debate' and v_listos * 2 > v_vivos
    or s.fase = 'cazador' and not exists (select 1 from lobo_jugadores where sala = p_sala and n = s.cazador and not listo and estado = 'esta') then
    v_hasta := clock_timestamp();
  end if;
  if v_hasta < s.hasta then update lobo_salas set hasta = v_hasta where id = p_sala; end if;
end $$;

/* Hace avanzar la sala si ya es la hora, y pasa el mando si el anfitrión no aparece. Lo llama cualquiera que consulte: con el
   bloqueo, si dos llegan a la vez, el segundo encuentra la fase ya cambiada. Avanza de a una fase, y la nueva dura entera. */
create or replace function public.lobo_tic(p_sala uuid, p_n int) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare s lobo_salas; v_otro int;
begin
  for vuelta in 1..2 loop
    if vuelta = 1 then select * into s from lobo_salas where id = p_sala;
    else select * into s from lobo_salas where id = p_sala for update; end if;
    if not coalesce(s.hasta <= clock_timestamp() and s.resta is null, false) and (p_n = s.anfitrion
      or exists (select 1 from lobo_jugadores where sala = p_sala and n = s.anfitrion and estado = 'esta' and visto > now() - interval '120 seconds')) then return; end if;
  end loop;
  if s.hasta <= clock_timestamp() and s.resta is null then perform lobo_avanzar(p_sala); end if;
  if p_n <> s.anfitrion and not exists (select 1 from lobo_jugadores where sala = p_sala and n = s.anfitrion and estado = 'esta' and visto > now() - interval '120 seconds') then
    select n into v_otro from lobo_jugadores where sala = p_sala and estado = 'esta' and (n = p_n or visto > now() - interval '40 seconds') order by integrante is null, n limit 1;
    update lobo_salas set anfitrion = v_otro where id = p_sala and v_otro is not null;
  end if;
end $$;

/* Alguien se fue o lo sacaron */
create or replace function public.lobo_quitar(p_sala uuid, p_n int, p_estado text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare s lobo_salas; j lobo_jugadores; v text;
begin
  select * into s from lobo_salas where id = p_sala;
  select * into j from lobo_jugadores where sala = p_sala and n = p_n;
  if s.fase = 'espera' and p_estado = 'salio' then delete from lobo_jugadores where sala = p_sala and n = p_n;
  else update lobo_jugadores set estado = p_estado, vivo = false where sala = p_sala and n = p_n; end if;
  if not exists (select 1 from lobo_jugadores where sala = p_sala and estado = 'esta') then delete from lobo_salas where id = p_sala; return; end if;
  if s.anfitrion = p_n then
    update lobo_salas set anfitrion = (select n from lobo_jugadores where sala = p_sala and estado = 'esta' order by visto < now() - interval '40 seconds', integrante is null, n limit 1) where id = p_sala;
  end if;
  if s.fase in ('espera', 'final') then return; end if;
  if s.cazador = p_n and s.fase <> 'tiro' then
    if s.fase = 'cazador' then perform lobo_apurar(p_sala); else update lobo_salas set cazador = null where id = p_sala; end if;
  end if;
  if not j.vivo then return; end if;
  update lobo_salas set ultima_muerte = ronda where id = p_sala;
  perform lobo_anotar(p_sala, jsonb_build_object('que', 'salio', 'r', s.ronda, 'n', p_n));
  -- Mientras se muestra lo que pasó, la cuenta la hace lobo_avanzar
  if s.fase in ('reparto', 'noche', 'debate', 'votacion') then
    v := lobo_hay_ganador(p_sala);
    if v is not null then perform lobo_final(p_sala, v); else perform lobo_apurar(p_sala); end if;
  end if;
end $$;

-- ---------- Lo que llama la app ----------

/* Lo que veo, o casi nada si no cambió desde la huella `p_v`. La hora va aparte, para que los relojes de todos marquen lo mismo. */
create or replace function public.lobo_contestar(p_v text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo lobo_jugadores := lobo_yo(); d jsonb; h text; t numeric := floor(extract(epoch from clock_timestamp()) * 1000);
begin
  if yo.sala is null then
    return jsonb_build_object('t', t, 'afuera', case when exists (select 1 from lobo_jugadores j join lobo_salas s on s.id = j.sala
      where j.uid = auth.uid() and j.estado = 'echado' and s.vence > now()) then 'echado' else 'nada' end);
  end if;
  -- Al final, sin tener que esperar a nadie más: así dos consultas a la vez no se traban entre ellas
  if yo.visto < now() - interval '15 seconds' then update lobo_jugadores set visto = now() where sala = yo.sala and n = yo.n; end if;
  d := lobo_ver(yo.sala, yo.n);
  h := md5(d::text);
  return jsonb_build_object('t', t, 'v', h) || case when h is distinct from p_v then jsonb_build_object('d', d) else '{}' end;
end $$;

create or replace function public.lobo_estado(p_v text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo lobo_jugadores := lobo_yo();
begin
  if yo.sala is not null then perform lobo_tic(yo.sala, yo.n); end if;
  return lobo_contestar(p_v);
end $$;

/* Me saca de la sala donde esté */
create or replace function public.lobo_dejar() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo lobo_jugadores := lobo_yo();
begin
  if yo.sala is null then return; end if;
  perform 1 from lobo_salas where id = yo.sala for update;
  perform lobo_quitar(yo.sala, yo.n, 'salio');
end $$;

create or replace function public.lobo_salir() returns void
language plpgsql security definer set search_path = public, pg_temp as $$ begin perform lobo_dejar(); end $$;

create or replace function public.lobo_crear() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare i piedra_integrantes := piedra_yo(); v uuid; v_codigo text;
begin
  perform 1 from piedra_integrantes where id = i.id for update;   -- de a una por persona, para que el tope valga
  perform lobo_limpiar();
  perform lobo_dejar();
  -- Las que abrí y quedaron sin nadie no ocupan lugar
  delete from lobo_salas s where s.creador = i.id and not exists (select 1 from lobo_jugadores j where j.sala = s.id and j.estado = 'esta' and j.visto > now() - interval '10 minutes');
  if (select count(*) from lobo_salas where creador = i.id) >= 3 then raise exception 'Ya abriste tres salas que siguen en uso. Entrá a una de esas o esperá a que terminen.'; end if;
  if (select count(*) from lobo_salas) >= 40 then raise exception 'Hay demasiadas salas abiertas. Probá en un rato.'; end if;
  v_codigo := lobo_sortear_codigo();
  insert into lobo_salas (codigo, creador) values (v_codigo, i.id) returning id into v;
  insert into lobo_jugadores (sala, n, uid, integrante, nombre, entro) values (v, 1, auth.uid(), i.id, i.nombre, v_codigo);
  return lobo_contestar(null);
end $$;

/* Entrar con el código. Un integrante entra con su nombre; un invitado, con un apodo. Los errores van en `error` y no como falla,
   porque una falla desharía también la anotación del intento. */
create or replace function public.lobo_entrar(p_codigo text, p_apodo text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_codigo text := left(upper(regexp_replace(coalesce(p_codigo, ''), '[^0-9A-Za-z]', '', 'g')), 20);
  i piedra_integrantes; s lobo_salas; j lobo_jugadores; v_nombre text; v_base text; v_vez int := 1; v_n int;
begin
  if auth.uid() is null then raise exception 'Falta iniciar sesión.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('lobo' || auth.uid()::text, 0));   -- de a un intento por celular
  -- Volver: ya estoy en esa sala, aunque el código haya cambiado desde que entré
  j := lobo_yo();
  if j.sala is not null and exists (select 1 from lobo_salas x where x.id = j.sala and v_codigo in (x.codigo, j.entro)) then return lobo_estado(null); end if;

  perform lobo_limpiar();
  if (select count(*) from lobo_intentos where uid = auth.uid()) >= 8 then return jsonb_build_object('error', 'Probaste muchos códigos. Esperá unos minutos.'); end if;
  select * into s from lobo_salas where codigo = v_codigo;
  if s.id is null then
    insert into lobo_intentos (uid) values (auth.uid());
    return jsonb_build_object('error', 'Esa sala no existe o ya se cerró. Pedí el enlace de nuevo.', 'codigo', true);
  end if;
  select x.* into i from piedra_integrantes x join piedra_sesiones z on z.integrante = x.id where z.uid = auth.uid();
  v_nombre := coalesce(i.nombre, trim(left(trim(regexp_replace(regexp_replace(left(coalesce(p_apodo, ''), 200),
    '[\u0001-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]', '', 'g'), '\s+', ' ', 'g')), 16)));
  if v_nombre = '' then return jsonb_build_object('error', 'Poné un apodo para que sepan quién sos.', 'apodo', true); end if;

  -- Se bloquean la sala que dejo y la nueva, siempre en el mismo orden
  perform 1 from lobo_salas where id in (s.id, j.sala) order by id for update;
  if j.sala is not null then perform lobo_quitar(j.sala, j.n, 'salio'); end if;
  if not exists (select 1 from lobo_salas where id = s.id and codigo = v_codigo) then return jsonb_build_object('error', 'Esa sala no existe o ya se cerró. Pedí el enlace de nuevo.', 'codigo', true); end if;

  -- ¿Ya tenía un lugar? Por la sesión o, si es del grupo, por quién es (cambió de celular)
  select * into j from lobo_jugadores where sala = s.id and (uid = auth.uid() or integrante = i.id) order by estado = 'echado' desc, estado = 'esta' desc limit 1;
  if j.estado = 'echado' then return jsonb_build_object('error', 'Te sacaron de esta sala.'); end if;
  if j.estado is distinct from 'esta' and (select count(*) from lobo_jugadores where sala = s.id and estado = 'esta') >= 18 then return jsonb_build_object('error', 'La sala está llena: entran 18.'); end if;

  -- Dos iguales confundirían al votar
  v_base := v_nombre;
  while exists (select 1 from lobo_jugadores where sala = s.id and n is distinct from j.n and lower(nombre) = lower(v_nombre)) loop
    if i.id is null then return jsonb_build_object('error', 'Ya hay alguien con ese apodo en la sala. Elegí otro.', 'apodo', true); end if;
    v_vez := v_vez + 1; v_nombre := v_base || ' ' || v_vez;
  end loop;
  if j.n is not null then
    update lobo_jugadores set estado = 'esta', uid = auth.uid(), nombre = v_nombre, visto = now(), entro = v_codigo where sala = s.id and n = j.n;
  else
    select coalesce(max(n), 0) + 1 into v_n from lobo_jugadores where sala = s.id;
    if v_n > 60 then return jsonb_build_object('error', 'Por esta sala ya pasó demasiada gente. Abran otra.'); end if;
    insert into lobo_jugadores (sala, n, uid, integrante, nombre, entro) values (s.id, v_n, auth.uid(), i.id, v_nombre, v_codigo);
  end if;
  update lobo_salas set vence = now() + interval '2 hours' where id = s.id;
  return lobo_estado(null);
end $$;

/* Elegir a alguien y avisar que estoy listo. Sirve para todas las fases y todos los roles: de noche, todos hacen el mismo pedido. */
create or replace function public.lobo_elegir(p_paso int, p_eleccion int default null, p_listo bool default false) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo lobo_jugadores := lobo_yo(); s lobo_salas; v_puede bool;
begin
  if yo.sala is null then return lobo_contestar(null); end if;
  perform 1 from lobo_salas where id = yo.sala for update;
  perform lobo_tic(yo.sala, yo.n);
  select * into s from lobo_salas where id = yo.sala;
  yo := lobo_yo();
  if s.paso is distinct from p_paso or s.fase in ('espera', 'amanecer', 'resultado', 'tiro', 'final') then return lobo_contestar(null); end if;   -- llegó tarde
  if s.resta is not null then raise exception 'La partida está en pausa.'; end if;
  if yo.rol is null or (case when s.fase = 'cazador' then s.cazador <> yo.n else not yo.vivo end) then raise exception 'Ahora no podés elegir.'; end if;

  if p_eleccion is not null and s.fase in ('noche', 'votacion', 'cazador') then
    v_puede := p_eleccion = 0 or (exists (select 1 from lobo_jugadores where sala = s.id and n = p_eleccion and vivo) and case
      when s.fase <> 'noche' then p_eleccion <> yo.n
      when yo.rol = 'lobo' then not exists (select 1 from lobo_jugadores where sala = s.id and n = p_eleccion and rol = 'lobo')
      when yo.rol = 'medico' then p_eleccion is distinct from yo.cuidado
      when yo.rol = 'bruja' then case when p_eleccion = yo.n then yo.vida else yo.veneno end
      else p_eleccion <> yo.n end);
    if not v_puede then raise exception 'A esa persona no la podés elegir.'; end if;
    update lobo_jugadores set eleccion = p_eleccion where sala = s.id and n = yo.n;
  end if;
  if p_listo is distinct from yo.listo then
    if p_listo and s.fase in ('noche', 'votacion', 'cazador') and coalesce(p_eleccion, yo.eleccion) is null then raise exception 'Elegí a alguien, o «Nadie».'; end if;
    update lobo_jugadores set listo = p_listo, visto = now() where sala = s.id and n = yo.n;
    perform lobo_apurar(s.id);
    if s.fase <> 'noche' then perform lobo_tic(s.id, yo.n); end if;
  end if;
  return lobo_contestar(null);
end $$;

/* Mi lugar en la sala, si la manejo yo. La deja bloqueada. */
create or replace function public.lobo_yo_anfitrion() returns public.lobo_jugadores
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo lobo_jugadores := lobo_yo();
begin
  if yo.sala is null then raise exception 'La sala ya se cerró.'; end if;
  perform 1 from lobo_salas where id = yo.sala for update;
  if (select anfitrion from lobo_salas where id = yo.sala) is distinct from yo.n then raise exception 'Solo quien maneja la sala puede hacer eso.'; end if;
  return yo;
end $$;

/* Los ajustes, antes de repartir. Llega solo lo que cambia; `roles` en null vuelve al reparto sugerido. */
create or replace function public.lobo_configurar(p_ajustes jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo lobo_jugadores := lobo_yo_anfitrion(); r jsonb := p_ajustes->'roles'; v jsonb;
begin
  if (select fase from lobo_salas where id = yo.sala) <> 'espera' then raise exception 'Eso se cambia antes de repartir.'; end if;
  if jsonb_typeof(r) = 'object' then
    select jsonb_object_agg(k, least(case when k = 'lobo' then 8 else 1 end, greatest(case when k = 'lobo' then 1 else 0 end,
      case when jsonb_typeof(r->k) = 'number' then least(99, greatest(0, (r->>k)::numeric))::int else 0 end)))
      into v from unnest(array['lobo', 'vidente', 'medico', 'cazador', 'bruja', 'bufon']) k;
  end if;
  update lobo_salas set
    roles = case when p_ajustes ? 'roles' then v else roles end,
    seg_noche = case when jsonb_typeof(p_ajustes->'seg_noche') = 'number' then least(120, greatest(30, (p_ajustes->>'seg_noche')::numeric))::int else seg_noche end,
    seg_debate = case when jsonb_typeof(p_ajustes->'seg_debate') = 'number' then least(900, greatest(30, (p_ajustes->>'seg_debate')::numeric))::int else seg_debate end,
    seg_voto = case when jsonb_typeof(p_ajustes->'seg_voto') = 'number' then least(180, greatest(20, (p_ajustes->>'seg_voto')::numeric))::int else seg_voto end,
    revelar = case when jsonb_typeof(p_ajustes->'revelar') = 'boolean' then (p_ajustes->>'revelar')::bool else revelar end,
    muertos_ven = case when jsonb_typeof(p_ajustes->'muertos_ven') = 'boolean' then (p_ajustes->>'muertos_ven')::bool else muertos_ven end
    where id = yo.sala;
  return lobo_contestar(null);
end $$;

/* Reparte los roles y arranca. Juegan los que están con la sala abierta. */
create or replace function public.lobo_repartir() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo lobo_jugadores := lobo_yo_anfitrion(); s lobo_salas; v_n int; r jsonb; v_mazo text[];
begin
  select * into s from lobo_salas where id = yo.sala;
  if s.fase <> 'espera' then return lobo_contestar(null); end if;   -- tocó dos veces
  update lobo_jugadores set visto = now() where sala = s.id and n = yo.n;
  select count(*) into v_n from lobo_jugadores where sala = s.id and estado = 'esta' and visto > now() - interval '60 seconds';
  if v_n < 5 then raise exception 'Hacen falta 5 jugadores con la sala abierta, y hay %.', v_n; end if;
  r := coalesce(s.roles, lobo_reparto(v_n));
  if (r->>'lobo')::int * 2 >= v_n - 1 then raise exception 'Para % jugadores son demasiados lobos.', v_n; end if;
  select array_agg(k.key) into v_mazo from jsonb_each_text(r) k, generate_series(1, k.value::int);
  if cardinality(v_mazo) > v_n then raise exception 'Hay más roles que jugadores: son % y elegiste %.', v_n, cardinality(v_mazo); end if;
  v_mazo := v_mazo || array_fill('aldeano'::text, array[v_n - cardinality(v_mazo)]);

  update lobo_jugadores set rol = null, vivo = false, nota = null, vistos = '[]', cuidado = null, vida = false, veneno = false where sala = s.id;
  with mezcla as (select n, row_number() over (order by gen_random_uuid()) as lugar from lobo_jugadores where sala = s.id and estado = 'esta' and visto > now() - interval '60 seconds')
  update lobo_jugadores j set rol = v_mazo[m.lugar], vivo = true, vida = v_mazo[m.lugar] = 'bruja', veneno = v_mazo[m.lugar] = 'bruja' from mezcla m where j.sala = s.id and j.n = m.n;
  update lobo_salas set partida = partida + 1, ronda = 0, ultima_muerte = 0, cazador = null, tras = null, ganador = null, cronica = '[]', historia = '[]',
    en_juego = r || jsonb_build_object('aldeano', v_n - (select sum(value::int) from jsonb_each_text(r))) where id = s.id;
  perform lobo_a_fase(s.id, 'reparto', 60);
  return lobo_contestar(null);
end $$;

/* Lo que puede hacer el anfitrión: pausar, seguir, terminar (muestra los roles y no cuenta), otra, sacar, pasar (el mando) y cerrar */
create or replace function public.lobo_manejar(p_que text, p_n int default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo lobo_jugadores := lobo_yo_anfitrion(); s lobo_salas; jugando bool;
begin
  select * into s from lobo_salas where id = yo.sala;
  jugando := s.fase not in ('espera', 'final');
  if p_que in ('sacar', 'pasar') and (p_n = yo.n or not exists (select 1 from lobo_jugadores where sala = s.id and n = p_n and estado = 'esta')) then raise exception 'Esa persona ya no está en la sala.'; end if;
  case p_que
    when 'pausar' then if jugando and s.resta is null then
      update lobo_salas set resta = greatest(interval '3 seconds', s.hasta - clock_timestamp()), hasta = null, vence = now() + interval '2 hours' where id = s.id; end if;
    when 'seguir' then if jugando and s.resta is not null then
      update lobo_salas set hasta = clock_timestamp() + s.resta, resta = null,
        desde = clock_timestamp() + s.resta - make_interval(secs => case s.fase when 'noche' then s.seg_noche when 'debate' then s.seg_debate when 'votacion' then s.seg_voto else 60 end) where id = s.id;
      perform lobo_apurar(s.id); end if;
    when 'terminar' then if jugando then perform lobo_final(s.id, null); end if;
    when 'otra' then if s.fase = 'final' then
      update lobo_jugadores set rol = null, vivo = false, eleccion = null, listo = false, nota = null, vistos = '[]' where sala = s.id;
      delete from lobo_jugadores where sala = s.id and estado = 'salio';
      update lobo_salas set fase = 'espera', paso = paso + 1, ronda = 0, hasta = null, cronica = '[]', historia = '[]', ganador = null, en_juego = null, vence = now() + interval '2 hours' where id = s.id; end if;
    when 'sacar' then
      perform lobo_quitar(s.id, p_n, 'echado');
      update lobo_salas set codigo = lobo_sortear_codigo() where id = s.id;   -- si no, volvería con el mismo enlace y otro apodo
    when 'pasar' then update lobo_salas set anfitrion = p_n where id = s.id;
    when 'cerrar' then delete from lobo_salas where id = s.id;
    else raise exception 'No se entendió el pedido.';
  end case;
  return lobo_contestar(null);
end $$;

/* Partidas y ganadas de cada integrante, para el Arcade */
create or replace function public.lobo_estadisticas_lista() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo();
begin
  perform lobo_limpiar();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'nombre', i.nombre, 'yo', i.id = yo.id, 'partidas', e.partidas, 'ganadas', e.ganadas)
    order by e.ganadas desc, e.partidas, lower(i.nombre)), '[]') from lobo_estadisticas e join piedra_integrantes i on i.id = e.integrante);
end $$;

-- ---------- Permisos: nadie puede llamar nada, salvo lo que se habilita acá ----------

do $$ declare f record; begin
  for f in select p.oid::regprocedure as firma, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'lobo\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.firma);
    if f.proname in ('lobo_estado', 'lobo_crear', 'lobo_entrar', 'lobo_salir', 'lobo_elegir', 'lobo_configurar', 'lobo_repartir', 'lobo_manejar', 'lobo_estadisticas_lista') then
      execute format('grant execute on function %s to authenticated', f.firma);
    end if;
  end loop;
end $$;

commit;

notify pgrst, 'reload schema';
select 'Hombre Lobo está listo: se juega desde el Arcade' as resultado;
