-- Color del disco de cada rutina. Ejecutar después de 0003 y ANTES de desplegar la versión que lo usa.
-- No borra datos y se puede repetir sin problema.

begin;

alter table public.routines add column if not exists
  color text check (color ~ '^#[0-9a-f]{6}$'); -- null = según su orden

-- Las rutinas que ya existen se quedan con el color que se les veía.
update public.routines r
set color = (array['#d8343c','#2f6fde','#f5c531','#2e9e5b','#eef2f3'])[(o.n - 1) % 5 + 1]
from (select id, row_number() over (partition by user_id order by position, id) as n
      from public.routines where not archived) o
where o.id = r.id and r.color is null;

create or replace function public.save_routine(p jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.routines as r (id, name, position, color)
  values ((p->>'id')::uuid, p->>'name', (p->>'position')::smallint, p->>'color')
  -- Una versión antigua de la app no manda color: se respeta el que hubiera.
  on conflict (id) do update set name = excluded.name, position = excluded.position,
    color = coalesce(excluded.color, r.color);

  delete from public.routine_exercises where routine_id = (p->>'id')::uuid;

  insert into public.routine_exercises (routine_id, exercise_id, position)
  select (p->>'id')::uuid, e.value::uuid, e.ordinality
  from jsonb_array_elements_text(p->'exercise_ids') with ordinality as e;
end $$;

commit;
