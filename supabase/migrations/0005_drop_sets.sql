-- Drop sets: las bajadas de peso de una serie. Ejecutar después de 0004 y ANTES de desplegar la versión que lo usa.
-- No borra datos y se puede repetir sin problema.

begin;

-- [{"weight_kg": 60, "reps": 8}, …] en el orden en que se hicieron, sin contar el peso inicial,
-- que sigue en weight_kg y reps. null = serie normal.
alter table public.workout_sets add column if not exists drops jsonb;
alter table public.workout_sets drop constraint if exists workout_sets_drops_check;
alter table public.workout_sets add constraint workout_sets_drops_check check (
  drops is null or (
    jsonb_typeof(drops) = 'array'
    and jsonb_array_length(drops) between 1 and 10
    and jsonb_array_length(drops) = jsonb_array_length(jsonb_path_query_array(drops,
      'strict $[*] ? (@.weight_kg >= 0 && @.weight_kg <= 9999 && @.reps >= 1 && @.reps <= 200)'))
  )
);

create or replace function public.save_workout(p jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.workouts
    (id, date, routine_id, duration_minutes, cardio_minutes, cardio_notes, general_notes, created_at)
  values ((p->>'id')::uuid, (p->>'date')::date, (p->>'routine_id')::uuid, (p->>'duration_minutes')::smallint,
          (p->>'cardio_minutes')::smallint, p->>'cardio_notes', p->>'general_notes', (p->>'created_at')::timestamptz)
  on conflict (id) do update set
    date = excluded.date, routine_id = excluded.routine_id, duration_minutes = excluded.duration_minutes,
    cardio_minutes = excluded.cardio_minutes, cardio_notes = excluded.cardio_notes, general_notes = excluded.general_notes;

  delete from public.workout_sets where workout_id = (p->>'id')::uuid;

  insert into public.workout_sets
    (id, workout_id, exercise_id, exercise_order, set_number, set_type, weight_kg, reps, rir, drops)
  select s.id, (p->>'id')::uuid, s.exercise_id, s.exercise_order, s.set_number, s.set_type, s.weight_kg, s.reps, s.rir, s.drops
  from jsonb_to_recordset(p->'sets') as s(id uuid, exercise_id uuid, exercise_order smallint,
    set_number smallint, set_type text, weight_kg numeric, reps smallint, rir smallint, drops jsonb);
end $$;

commit;
