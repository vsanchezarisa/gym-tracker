-- Pone al día el catálogo de las cuentas que ya existían. Ejecutar una sola vez, después de 0002.
-- Los ejercicios se renombran o archivan, nunca se borran: las series antiguas se conservan.
-- Afecta a todas las cuentas del proyecto. En una base de datos recién creada no hace nada.

begin;

update public.exercises e set name = v.nuevo
from (values
  ('Jalón al pecho', 'Jalón al pecho (agarre prono)'),
  ('Extensión de tríceps', 'Extensión de tríceps con cuerda'),
  ('Extensión sobre la cabeza', 'Extensión sobre la cabeza con mancuerna unilateral')
) as v(viejo, nuevo)
where lower(e.name) = lower(v.viejo) and not e.archived
  -- Si ya creaste a mano uno con el nombre nuevo, no se toca ninguno de los dos.
  and not exists (select 1 from public.exercises x
                  where x.user_id = e.user_id and lower(x.name) = lower(v.nuevo) and not x.archived);

update public.exercises set archived = true
where lower(name) in ('remo en polea baja', 'zancadas', 'press militar') and not archived;

insert into public.exercises (user_id, name, muscle_group)
select u.user_id, v.name, v.muscle_group
from (select distinct user_id from public.exercises) u
cross join (values
  ('Extensión de tríceps con agarre V', 'Tríceps'),
  ('Crunch abdominal en máquina', 'Core')
) as v(name, muscle_group)
on conflict do nothing;

commit;
