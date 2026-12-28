-- App de Krabor: tablas y funciones para Supabase.
-- Pegar TODO en Supabase → SQL Editor → Run. Se puede volver a correr sin perder datos.
-- Todo empieza con "krabor_", así convive con lo que ya tengas en la base.
--
-- Seguridad: las tablas quedan cerradas (RLS activado, sin políticas). La app solo puede usar
-- las funciones de abajo, y cada una controla quién pregunta antes de devolver algo.

-- Control: con 6-mundos.sql ya instalado, este archivo volvería atrás funciones que ahora separan los mundos.
do $$ begin
  if to_regclass('public.krabor_mundos') is not null then
    raise exception 'No hace falta correr este archivo: la base ya está en una versión más nueva (6-mundos.sql). No se cambió nada.';
  end if;
end $$;

create table if not exists public.krabor_ajustes (
  id int primary key default 1 check (id = 1),
  clave text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  mundo text not null default 'Krabor',
  firebase jsonb,
  sincronizado timestamptz
);
insert into public.krabor_ajustes (id) values (1) on conflict do nothing;

create table if not exists public.krabor_miembros (
  id text primary key,                 -- id del usuario en Foundry
  nombre text not null,
  es_dm boolean not null default false,
  codigo text unique                   -- código de invitación, sirve una sola vez
);
create table if not exists public.krabor_sesiones (
  uid uuid primary key,                -- sesión anónima de Supabase (un celular)
  miembro text not null references public.krabor_miembros(id) on delete cascade,
  creado timestamptz not null default now()
);
create table if not exists public.krabor_dispositivos (
  token text primary key,              -- dirección de notificaciones del celular
  uid uuid not null references public.krabor_sesiones(uid) on delete cascade
);
create table if not exists public.krabor_fichas (
  id text primary key,
  nombre text not null,
  usuarios text[] not null default '{}',   -- jugadores que pueden verla
  datos jsonb not null,
  actualizado timestamptz not null default now()
);

create or replace function public.krabor_norm(t text) returns text
language sql immutable parallel safe set search_path = pg_catalog as
$$ select translate(lower(coalesce(t, '')), 'áéíóúüàèìòùñ', 'aeiouuaeioun') $$;

create table if not exists public.krabor_wiki (
  id text primary key,
  seccion text not null,               -- partidas | mundo | diarios | reglas
  grupo text not null default '',      -- capítulo, diario o tipo
  titulo text not null,
  contenido text not null default '',
  usuarios text[] not null default '{}',
  orden double precision not null default 0,
  busqueda tsvector generated always as (
    setweight(to_tsvector('spanish'::regconfig, titulo), 'A') || to_tsvector('spanish'::regconfig, contenido)) stored
);
create index if not exists krabor_wiki_busqueda on public.krabor_wiki using gin (busqueda);
create index if not exists krabor_wiki_seccion on public.krabor_wiki (seccion, orden);

create table if not exists public.krabor_reuniones (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  fecha timestamptz not null,
  lugar text not null default '',
  notas text not null default '',
  cancelada boolean not null default false,
  creado timestamptz not null default now()
);
create table if not exists public.krabor_asistencias (
  reunion uuid not null references public.krabor_reuniones(id) on delete cascade,
  miembro text not null references public.krabor_miembros(id) on delete cascade,
  respuesta text not null check (respuesta in ('si', 'no', 'quizas')),
  actualizado timestamptz not null default now(),
  primary key (reunion, miembro)
);
create table if not exists public.krabor_consultas (
  id uuid primary key default gen_random_uuid(),
  miembro text not null references public.krabor_miembros(id) on delete cascade,
  pregunta text not null,
  respuesta text,
  fuentes jsonb not null default '[]',
  creado timestamptz not null default now()
);

do $$ declare t text; begin
  foreach t in array array['ajustes','miembros','sesiones','dispositivos','fichas','wiki','reuniones','asistencias','consultas'] loop
    execute format('alter table public.krabor_%s enable row level security', t);
    execute format('revoke all on public.krabor_%s from anon, authenticated', t);
  end loop;
end $$;

-- ---------- Quién pregunta ----------

create or replace function public.krabor_yo() returns public.krabor_miembros
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m krabor_miembros;
begin
  select mi.* into m from krabor_miembros mi join krabor_sesiones s on s.miembro = mi.id where s.uid = auth.uid();
  if m.id is null then raise exception 'Este celular no está unido a la campaña.' using errcode = 'P0001', hint = 'sin_sesion'; end if;
  return m;
end $$;

create or replace function public.krabor_yo_dm() returns public.krabor_miembros
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m krabor_miembros := krabor_yo();
begin
  if not m.es_dm then raise exception 'Solo el DM puede hacer eso.'; end if;
  return m;
end $$;

create or replace function public.krabor_codigo() returns text
language sql volatile set search_path = pg_catalog as
$$ select upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)) $$;

-- ---------- Foundry → Supabase ----------

create or replace function public.krabor_sync(p_clave text, p_lote jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not exists (select 1 from krabor_ajustes where clave = p_clave) then raise exception 'La clave de sincronización no es correcta.'; end if;

  if p_lote ? 'mundo' then update krabor_ajustes set mundo = p_lote->>'mundo' where id = 1; end if;
  if jsonb_typeof(p_lote->'firebase') = 'object' then update krabor_ajustes set firebase = p_lote->'firebase' where id = 1; end if;

  if p_lote ? 'usuarios' then
    insert into krabor_miembros (id, nombre, es_dm, codigo)
      select u->>'id', u->>'nombre', (u->>'es_dm')::boolean, krabor_codigo() from jsonb_array_elements(p_lote->'usuarios') u
      on conflict (id) do update set nombre = excluded.nombre, es_dm = excluded.es_dm;
    delete from krabor_miembros where id not in (select u->>'id' from jsonb_array_elements(p_lote->'usuarios') u);
  end if;

  if p_lote ? 'fichas' then
    insert into krabor_fichas (id, nombre, usuarios, datos, actualizado)
      select f->>'id', f->>'nombre', array(select jsonb_array_elements_text(f->'usuarios')), f->'datos', now()
      from jsonb_array_elements(p_lote->'fichas') f
      on conflict (id) do update set nombre = excluded.nombre, usuarios = excluded.usuarios, datos = excluded.datos, actualizado = now();
  end if;
  if p_lote ? 'wiki' then
    insert into krabor_wiki (id, seccion, grupo, titulo, contenido, usuarios, orden)
      select w->>'id', w->>'seccion', w->>'grupo', w->>'titulo', w->>'contenido',
        array(select jsonb_array_elements_text(w->'usuarios')), (w->>'orden')::double precision
      from jsonb_array_elements(p_lote->'wiki') w
      on conflict (id) do update set seccion = excluded.seccion, grupo = excluded.grupo, titulo = excluded.titulo,
        contenido = excluded.contenido, usuarios = excluded.usuarios, orden = excluded.orden;
  end if;

  -- Listas completas de lo que existe hoy en Foundry: lo que no figura se borra
  if p_lote ? 'ids_fichas' then
    delete from krabor_fichas where id not in (select jsonb_array_elements_text(p_lote->'ids_fichas'));
  end if;
  if p_lote ? 'ids_wiki' then
    delete from krabor_wiki where id not in (select jsonb_array_elements_text(p_lote->'ids_wiki'));
    update krabor_ajustes set sincronizado = now() where id = 1;
  end if;

  return jsonb_build_object('miembros', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'nombre', m.nombre, 'es_dm', m.es_dm,
      'codigo', m.codigo, 'celulares', (select count(*) from krabor_sesiones s where s.miembro = m.id)) order by m.es_dm desc, m.nombre), '[]')
    from krabor_miembros m));
end $$;

-- ---------- Entrar a la app ----------

create or replace function public.krabor_perfil() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m krabor_miembros := krabor_yo();
begin
  return (select jsonb_build_object('id', m.id, 'nombre', m.nombre, 'es_dm', m.es_dm, 'mundo', a.mundo,
    'firebase', a.firebase, 'sincronizado', a.sincronizado) from krabor_ajustes a);
end $$;

create or replace function public.krabor_unirse(p_codigo text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id text;
begin
  if auth.uid() is null then raise exception 'Falta iniciar sesión.'; end if;
  update krabor_miembros set codigo = null
    where codigo = upper(regexp_replace(coalesce(p_codigo, ''), '[^0-9A-Za-z]', '', 'g')) returning id into v_id;
  if v_id is null then raise exception 'Esa invitación no existe o ya se usó. Pedile otra al DM.'; end if;
  insert into krabor_sesiones (uid, miembro) values (auth.uid(), v_id)
    on conflict (uid) do update set miembro = excluded.miembro, creado = now();
  return krabor_perfil();
end $$;

create or replace function public.krabor_salir() returns void
language sql security definer set search_path = public, pg_temp as
$$ delete from krabor_sesiones where uid = auth.uid() $$;

create or replace function public.krabor_dispositivo(p_token text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform krabor_yo();
  delete from krabor_dispositivos where uid = auth.uid();
  insert into krabor_dispositivos (token, uid) values (p_token, auth.uid()) on conflict (token) do update set uid = excluded.uid;
end $$;

create or replace function public.krabor_miembros_lista() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform krabor_yo_dm();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'nombre', m.nombre, 'es_dm', m.es_dm, 'codigo', m.codigo,
    'celulares', (select count(*) from krabor_sesiones s where s.miembro = m.id)) order by m.es_dm desc, m.nombre), '[]') from krabor_miembros m);
end $$;

create or replace function public.krabor_invitar(p_miembro text, p_desvincular boolean default false) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare v text := krabor_codigo();
begin
  perform krabor_yo_dm();
  update krabor_miembros set codigo = v where id = p_miembro;
  if not found then raise exception 'Ese jugador ya no existe.'; end if;
  if p_desvincular then delete from krabor_sesiones where miembro = p_miembro and uid <> auth.uid(); end if;
  return v;
end $$;

-- ---------- Fichas y wiki (con los permisos de cada uno) ----------

create or replace function public.krabor_fichas_lista() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m krabor_miembros := krabor_yo();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'nombre', f.nombre, 'datos', f.datos, 'actualizado', f.actualizado,
      'jugadores', (select coalesce(jsonb_agg(j.nombre order by j.nombre), '[]') from krabor_miembros j where j.id = any (f.usuarios) and not j.es_dm))
    order by f.nombre), '[]') from krabor_fichas f where m.es_dm or m.id = any (f.usuarios));
end $$;

create or replace function public.krabor_wiki_lista(p_seccion text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m krabor_miembros := krabor_yo();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'grupo', w.grupo, 'titulo', w.titulo,
      'secreto', cardinality(w.usuarios) = 0) order by w.orden, w.titulo), '[]')
    from krabor_wiki w where w.seccion = p_seccion and (m.es_dm or m.id = any (w.usuarios)));
end $$;

create or replace function public.krabor_wiki_leer(p_id text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m krabor_miembros := krabor_yo();
begin
  return (select jsonb_build_object('id', w.id, 'seccion', w.seccion, 'grupo', w.grupo, 'titulo', w.titulo, 'contenido', w.contenido,
      'secreto', cardinality(w.usuarios) = 0)
    from krabor_wiki w where w.id = p_id and (m.es_dm or m.id = any (w.usuarios)));
end $$;

-- p_ambito: 'todo', 'lore' (todo menos el reglamento) o 'reglas'
create or replace function public.krabor_wiki_buscar(p_consulta text, p_ambito text default 'todo') returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  m krabor_miembros := krabor_yo();
  q text := trim(krabor_norm(left(p_consulta, 200)));
  tq tsquery := replace(plainto_tsquery('spanish', left(p_consulta, 200))::text, ' & ', ' | ')::tsquery;
begin
  if q = '' then return '[]'; end if;
  return (select coalesce(jsonb_agg(to_jsonb(r) - 'puntos' order by r.puntos desc, r.titulo), '[]') from (
    select w.id, w.seccion, w.grupo, w.titulo, left(w.contenido, 160) as extracto, cardinality(w.usuarios) = 0 as secreto,
      (case when krabor_norm(w.titulo) = q then 100 when position(q in krabor_norm(w.titulo)) > 0 then 40 else 0 end)
        + 10 * ts_rank(w.busqueda, tq) as puntos
    from krabor_wiki w
    where (m.es_dm or m.id = any (w.usuarios))
      and (p_ambito = 'todo' or (p_ambito = 'reglas') = (w.seccion = 'reglas'))
      and (w.busqueda @@ tq or position(q in krabor_norm(w.titulo)) > 0)
    order by puntos desc, w.titulo limit 20) r);
end $$;

-- ---------- Reuniones ----------

create or replace function public.krabor_reuniones_lista() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m krabor_miembros := krabor_yo();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'titulo', r.titulo, 'fecha', r.fecha, 'lugar', r.lugar, 'notas', r.notas,
      'cancelada', r.cancelada,
      'mi_respuesta', (select a.respuesta from krabor_asistencias a where a.reunion = r.id and a.miembro = m.id),
      'respuestas', (select coalesce(jsonb_agg(jsonb_build_object('nombre', x.nombre, 'respuesta', a.respuesta) order by x.nombre), '[]')
        from krabor_miembros x left join krabor_asistencias a on a.miembro = x.id and a.reunion = r.id
        where a.respuesta is not null or exists (select 1 from krabor_sesiones s where s.miembro = x.id)))
    order by r.fecha), '[]') from krabor_reuniones r where r.fecha > now() - interval '60 days');
end $$;

create or replace function public.krabor_reunion_guardar(p_id uuid, p_titulo text, p_fecha timestamptz, p_lugar text, p_notas text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v uuid; v_fecha timestamptz;
begin
  perform krabor_yo_dm();
  if trim(coalesce(p_titulo, '')) = '' then raise exception 'Ponele un título a la reunión.'; end if;
  if p_id is null then
    insert into krabor_reuniones (titulo, fecha, lugar, notas) values (trim(p_titulo), p_fecha, coalesce(p_lugar, ''), coalesce(p_notas, ''))
      returning id into v;
  else
    select fecha into v_fecha from krabor_reuniones where id = p_id;
    update krabor_reuniones set titulo = trim(p_titulo), fecha = p_fecha, lugar = coalesce(p_lugar, ''), notas = coalesce(p_notas, ''),
      cancelada = false where id = p_id returning id into v;
    if v is null then raise exception 'Esa reunión ya no existe.'; end if;
    if v_fecha <> p_fecha then delete from krabor_asistencias where reunion = p_id; end if;   -- cambió la fecha: se pregunta de nuevo
  end if;
  return v;
end $$;

create or replace function public.krabor_reunion_cancelar(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform krabor_yo_dm();
  update krabor_reuniones set cancelada = true where id = p_id;
end $$;

create or replace function public.krabor_asistir(p_reunion uuid, p_respuesta text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare m krabor_miembros := krabor_yo();
begin
  if not exists (select 1 from krabor_reuniones where id = p_reunion and not cancelada) then raise exception 'Esa reunión se canceló.'; end if;
  insert into krabor_asistencias (reunion, miembro, respuesta) values (p_reunion, m.id, p_respuesta)
    on conflict (reunion, miembro) do update set respuesta = excluded.respuesta, actualizado = now();
end $$;

-- Qué aviso corresponde mandar y a qué celulares. El texto lo arma la base, no el celular.
-- 'reunion' y 'cancelada': del DM a todos. 'respuesta': de un jugador al DM.
create or replace function public.krabor_aviso(p_tipo text, p_reunion uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m krabor_miembros; r krabor_reuniones; v_resp text; v_titulo text; v_texto text;
begin
  m := case when p_tipo = 'respuesta' then krabor_yo() else krabor_yo_dm() end;
  select * into r from krabor_reuniones where id = p_reunion;
  if r.id is null then raise exception 'Esa reunión ya no existe.'; end if;
  if p_tipo = 'respuesta' then
    select respuesta into v_resp from krabor_asistencias where reunion = p_reunion and miembro = m.id;
    if v_resp is null then raise exception 'Todavía no respondiste.'; end if;
    v_titulo := m.nombre || case v_resp when 'si' then ' va' when 'no' then ' no puede ir' else ' quizás vaya' end;
    v_texto := r.titulo;
  elsif p_tipo = 'cancelada' then v_titulo := 'Reunión cancelada'; v_texto := r.titulo;
  else v_titulo := 'Nueva reunión: ' || r.titulo; v_texto := '¿Podés venir? Tocá para responder.';
  end if;
  return jsonb_build_object('titulo', v_titulo, 'texto', v_texto, 'fecha', r.fecha, 'tokens', (
    select coalesce(jsonb_agg(d.token), '[]') from krabor_dispositivos d join krabor_sesiones s on s.uid = d.uid
      join krabor_miembros x on x.id = s.miembro
      where x.id <> m.id and (p_tipo <> 'respuesta' or x.es_dm)));
end $$;

-- ---------- Oráculo ----------

create or replace function public.krabor_consulta_nueva(p_pregunta text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare m krabor_miembros := krabor_yo(); v uuid;
begin
  if trim(coalesce(p_pregunta, '')) = '' then raise exception 'Escribí una pregunta.'; end if;
  if (select count(*) from krabor_consultas where miembro = m.id and creado > now() - interval '1 day') >= 40 then
    raise exception 'Llegaste al máximo de 40 preguntas por día.';
  end if;
  insert into krabor_consultas (miembro, pregunta) values (m.id, left(p_pregunta, 1000)) returning id into v;
  return v;
end $$;

create or replace function public.krabor_consulta_responder(p_id uuid, p_respuesta text, p_fuentes jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare m krabor_miembros := krabor_yo();
begin
  update krabor_consultas set respuesta = p_respuesta, fuentes = coalesce(p_fuentes, '[]')
    where id = p_id and miembro = m.id and respuesta is null;
end $$;

create or replace function public.krabor_consultas_lista() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m krabor_miembros := krabor_yo();
begin
  return (select coalesce(jsonb_agg(to_jsonb(c) order by c.creado), '[]') from (
    select id, pregunta, respuesta, fuentes, creado from krabor_consultas
    where miembro = m.id and respuesta is not null order by creado desc limit 30) c);
end $$;

-- ---------- Permisos: nadie puede llamar nada, salvo lo que se habilita acá ----------

do $$ declare f record; begin
  for f in select p.oid::regprocedure as firma, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'krabor\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.firma);
    if f.proname = 'krabor_sync' then execute format('grant execute on function %s to anon, authenticated', f.firma);
    elsif f.proname not in ('krabor_yo', 'krabor_yo_dm', 'krabor_codigo', 'krabor_norm') then
      execute format('grant execute on function %s to authenticated', f.firma);
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';

-- Copiá este valor: es la «Clave de sincronización» que va en Foundry. No la compartas.
select clave as "Clave de sincronización (para Foundry)" from public.krabor_ajustes;
