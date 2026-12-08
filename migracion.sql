-- SOLO si ya habías creado alumnados con el schema anterior. Ejecuta una vez.
alter table public.alumnados add column if not exists clave text;
update public.alumnados set clave =
  translate(upper(regexp_replace(trim(nombre), '\s+', ' ', 'g')), 'ÁÀÄÂÉÈËÊÍÌÏÎÓÒÖÔÚÙÜÛÑ', 'AAAAEEEEIIIIOOOOUUUUN')
  || '|' ||
  translate(upper(regexp_replace(trim(periodo), '\s+', ' ', 'g')), 'ÁÀÄÂÉÈËÊÍÌÏÎÓÒÖÔÚÙÜÛÑ', 'AAAAEEEEIIIIOOOOUUUUN');
-- Si ya hay duplicados, conserva el más reciente
delete from public.alumnados a using public.alumnados b where a.clave = b.clave and a.id < b.id;
alter table public.alumnados alter column clave set not null;
alter table public.alumnados add constraint alumnados_clave_key unique (clave);
alter table public.alumnados drop constraint if exists alumnados_nombre_grupo_periodo_key;
