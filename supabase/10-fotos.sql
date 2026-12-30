-- La Piedra Autista: fotos de las juntadas. Las fotos enteras van al Google Drive de quien administra; acá queda quién la subió y una miniatura.
-- Correr DESPUÉS de 6-mundos.sql, en Supabase → SQL Editor → Run. Se puede repetir sin perder nada. No depende de los archivos 7, 8 y 9.
-- Para que anden las fotos también hacen falta google-drive/Fotos.gs y la función piedra-fotos (supabase/functions/piedra-fotos).
--
-- Quién hace qué:
--   · La app pide la lista, las miniaturas y los álbumes con su sesión.
--   · La función piedra-fotos pregunta acá, con la sesión de la persona, si puede subir, ver o borrar. Recién después habla con Google.
--   · El identificador de Drive no sale nunca hacia la app ni se le acepta: solo lo leen y lo anotan las funciones `piedra_al_foto_…`,
--     que puede llamar únicamente la función piedra-fotos con la llave de servicio.

begin;

do $$ begin
  if to_regprocedure('public.piedra_yo()') is null or to_regprocedure('public.piedra_juntadas_todas()') is null then
    raise exception 'Primero hay que correr los archivos 1 a 6. No se cambió nada.';
  end if;
end $$;

create table if not exists public.piedra_fotos (
  id uuid primary key,                 -- lo elige el celular: si repite el envío, es la misma foto
  juntada uuid not null references public.piedra_juntadas(id) on delete cascade,
  autor uuid references public.piedra_integrantes(id) on delete set null,
  estado text not null default 'subiendo' check (estado in ('subiendo', 'lista', 'borrada')),
  drive text unique,                   -- el archivo en Google Drive
  mini text not null default '',       -- JPEG chico en base64
  ancho int not null, alto int not null,
  intento timestamptz,                 -- desde cuándo se está mandando a Drive (null = nadie la está mandando)
  creado timestamptz not null default now(),
  check ((estado = 'lista') = (drive is not null))
);
create index if not exists piedra_fotos_juntada on public.piedra_fotos (juntada, creado);
create index if not exists piedra_fotos_autor on public.piedra_fotos (autor, creado);
alter table public.piedra_fotos enable row level security;
revoke all on public.piedra_fotos from public, anon, authenticated;

-- ---------- Lo que pide la app ----------

/* El álbum de una juntada. `subir`: null si se puede; si no, por qué no. */
create or replace function public.piedra_fotos_lista(p_juntada uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo(); j piedra_juntadas;
begin
  select * into j from piedra_juntadas where id = p_juntada;
  if j.id is null then raise exception 'Esa juntada ya no existe.'; end if;
  return jsonb_build_object('id', j.id, 'titulo', j.titulo, 'fecha', j.fecha, 'subir', piedra_al_foto_traba(j),
    'fotos', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'autor', i.nombre, 'mia', coalesce(f.autor = yo.id, false), 'borrable', yo.admin or coalesce(f.autor = yo.id, false),
        'creado', f.creado, 'ancho', f.ancho, 'alto', f.alto) order by f.creado, f.id), '[]')
      from piedra_fotos f left join piedra_integrantes i on i.id = f.autor where f.juntada = j.id and f.estado = 'lista'));
end $$;

/* Por qué no se pueden subir fotos a una juntada (null = se puede) */
create or replace function public.piedra_al_foto_traba(j public.piedra_juntadas) returns text
language sql stable set search_path = pg_catalog as $$
  select case when j.cancelada then 'Esa juntada se canceló.' when j.fecha > now() then 'Las fotos se pueden subir cuando empiece la juntada.' end
$$;

/* Las miniaturas de hasta 30 fotos: { id: base64 }. Van aparte de la lista porque pesan. */
create or replace function public.piedra_fotos_minis(p_ids jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform piedra_yo();
  if jsonb_typeof(p_ids) is distinct from 'array' then raise exception 'No se entendió el pedido.'; end if;
  return (select coalesce(jsonb_object_agg(f.id, f.mini), '{}') from piedra_fotos f where f.estado = 'lista' and f.id::text in (select x from jsonb_array_elements_text(p_ids) x limit 30));
end $$;

/* Las juntadas que tienen fotos, también las que ya no salen en la lista de juntadas */
create or replace function public.piedra_albumes_lista() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform piedra_yo();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'titulo', x.titulo, 'fecha', x.fecha, 'cuantas', x.cuantas, 'tapa', x.tapa) order by x.fecha desc), '[]') from (
    select j.id, j.titulo, j.fecha, count(*)::int as cuantas, (array_agg(f.id order by f.creado, f.id))[1] as tapa
      from piedra_fotos f join piedra_juntadas j on j.id = f.juntada where f.estado = 'lista' group by j.id order by j.fecha desc limit 300) x);
end $$;

-- ---------- Lo que pregunta la función piedra-fotos con la sesión de la persona ----------

/*
 * Antes de mandar una foto a Drive. Contesta { hecha: true } si ya estaba, o la carpeta y el nombre que lleva en Drive.
 * Mientras se manda queda tomada un minuto y medio: si el celular la repite, no se guarda dos veces.
 */
create or replace function public.piedra_foto_empezar(p_id uuid, p_juntada uuid, p_ancho int, p_alto int, p_mini text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo(); j piedra_juntadas; f piedra_fotos; v_traba text; v_hora timestamp;
begin
  if p_id is null then raise exception 'No se entendió el pedido.'; end if;
  select * into j from piedra_juntadas where id = p_juntada;
  if j.id is null then raise exception 'Esa juntada ya no existe.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('piedra_fotos', 0));   -- de a uno, para que los límites no se pasen con envíos a la vez
  select * into f from piedra_fotos where id = p_id;
  if f.id is not null and (f.autor is distinct from yo.id or f.juntada <> j.id or f.estado = 'borrada') then raise exception 'Esa foto ya no está.'; end if;
  if f.estado = 'lista' then return jsonb_build_object('hecha', true); end if;
  v_traba := piedra_al_foto_traba(j);
  if v_traba is not null then raise exception '%', v_traba; end if;
  if f.id is null then
    if p_ancho is null or p_alto is null or p_ancho not between 1 and 6000 or p_alto not between 1 and 6000 then raise exception 'Esa foto no sirve.'; end if;
    if p_mini is null or length(p_mini) > 60000 or length(p_mini) % 4 <> 0 or p_mini !~ '^/9j/[A-Za-z0-9+/]+={0,2}$' then raise exception 'Esa foto no sirve: tiene que ser un JPEG.'; end if;
    delete from piedra_fotos where estado <> 'lista' and creado < now() - interval '3 days';   -- las que nunca terminaron y las borradas
    if (select count(*) from piedra_fotos where juntada = j.id and estado <> 'borrada') >= 400 then raise exception 'Esta juntada ya tiene 400 fotos: no entran más.'; end if;
    if (select count(*) from piedra_fotos where juntada = j.id and autor = yo.id and estado <> 'borrada') >= 100 then raise exception 'Ya subiste 100 fotos a esta juntada: es el máximo por persona.'; end if;
    -- Las borradas también cuentan: si no, borrar y subir de nuevo llenaría el Drive
    if (select count(*) from piedra_fotos where autor = yo.id and creado > now() - interval '1 day') >= 200 then raise exception 'Subiste muchas fotos hoy. Probá mañana.'; end if;
    insert into piedra_fotos (id, juntada, autor, mini, ancho, alto, intento) values (p_id, j.id, yo.id, p_mini, p_ancho, p_alto, now()) returning * into f;
  elsif f.intento > now() - interval '90 seconds' then
    raise exception 'Esa foto todavía se está guardando.' using hint = 'en_curso';
  else
    update piedra_fotos set intento = now() where id = f.id;
  end if;
  v_hora := f.creado at time zone 'America/Argentina/Buenos_Aires';
  return jsonb_build_object('hecha', false, 'carpeta', to_char(j.fecha at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD') || ' ' || j.titulo,
    'nombre', to_char(v_hora, 'YYYY-MM-DD HH24.MI') || ' ' || yo.nombre || ' ' || left(f.id::text, 8) || '.jpg');
end $$;

/* Falla si no se puede ver */
create or replace function public.piedra_foto_puedo_ver(p_id uuid) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform piedra_yo();
  if not exists (select 1 from piedra_fotos where id = p_id and estado = 'lista') then raise exception 'Esa foto ya no está.'; end if;
end $$;

/* Falla si no se puede borrar: la borra quien la subió o quien administra */
create or replace function public.piedra_foto_puedo_borrar(p_id uuid) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare yo piedra_integrantes := piedra_yo(); f piedra_fotos;
begin
  select * into f from piedra_fotos where id = p_id and estado = 'lista';
  if f.id is null then raise exception 'Esa foto ya no está.'; end if;
  if not yo.admin and f.autor is distinct from yo.id then raise exception 'Solo puede borrarla quien la subió.'; end if;
end $$;

-- ---------- Lo que anota la función piedra-fotos con la llave de servicio ----------

create or replace function public.piedra_al_foto_terminar(p_id uuid, p_drive text) returns void
language sql security definer set search_path = public, pg_temp as $$
  update piedra_fotos set estado = 'lista', drive = p_drive, intento = null where id = p_id and estado = 'subiendo'
$$;

/* No se pudo mandar: se puede probar de nuevo enseguida */
create or replace function public.piedra_al_foto_soltar(p_id uuid) returns void
language sql security definer set search_path = public, pg_temp as $$
  update piedra_fotos set intento = null where id = p_id and estado = 'subiendo'
$$;

create or replace function public.piedra_al_foto_drive(p_id uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$ select drive from piedra_fotos where id = p_id and estado = 'lista' $$;

create or replace function public.piedra_al_foto_borrada(p_id uuid) returns void
language sql security definer set search_path = public, pg_temp as $$
  update piedra_fotos set estado = 'borrada', drive = null, mini = '', intento = null where id = p_id and estado = 'lista'
$$;

-- ---------- Permisos ----------

do $$ declare f record; begin
  for f in select p.oid::regprocedure as firma, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
    and (p.proname like 'piedra\_foto%' or p.proname like 'piedra\_al\_foto%' or p.proname = 'piedra_albumes_lista') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.firma);
    if f.proname not like 'piedra\_al\_%' then execute format('grant execute on function %s to authenticated', f.firma);
    elsif f.proname <> 'piedra_al_foto_traba' then execute format('grant execute on function %s to service_role', f.firma); end if;
  end loop;
end $$;

commit;

notify pgrst, 'reload schema';
select 'La base de las fotos está lista. Falta la función piedra-fotos y el script de Google.' as resultado;
