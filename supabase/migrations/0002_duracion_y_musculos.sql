-- Duración del entreno, y grupos Glúteo y Gemelo para quien ejecutó la primera versión de 0001.
-- Ejecutar después de 0001_init.sql. No borra datos y se puede repetir sin problema.

begin;

alter table public.exercises drop constraint if exists exercises_muscle_group_check;
alter table public.exercises add constraint exercises_muscle_group_check check (muscle_group in
  ('Pecho','Espalda','Cuádriceps','Isquios','Glúteo','Gemelo','Hombro','Bíceps','Tríceps','Antebrazo','Core'));

alter table public.workouts add column if not exists
  duration_minutes smallint check (duration_minutes between 1 and 1440); -- null = no se sabe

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
    (id, workout_id, exercise_id, exercise_order, set_number, set_type, weight_kg, reps, rir)
  select s.id, (p->>'id')::uuid, s.exercise_id, s.exercise_order, s.set_number, s.set_type, s.weight_kg, s.reps, s.rir
  from jsonb_to_recordset(p->'sets') as s(id uuid, exercise_id uuid, exercise_order smallint,
    set_number smallint, set_type text, weight_kg numeric, reps smallint, rir smallint);
end $$;

commit;
