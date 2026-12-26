-- Gym Tracker: esquema, RLS y funciones.
-- Pégalo entero en Supabase > SQL Editor y ejecútalo una sola vez.
--
-- Cada fila lleva user_id y las claves ajenas son compuestas (user_id, id): además de RLS,
-- la propia base de datos impide que una serie apunte al ejercicio o entreno de otro usuario.

begin;

-- ───────────── Tablas ─────────────

create table public.exercises (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name         text not null check (length(trim(name)) between 1 and 80),
  muscle_group text not null check (muscle_group in
    ('Pecho','Espalda','Cuádriceps','Isquios','Glúteo','Gemelo','Hombro','Bíceps','Tríceps','Antebrazo','Core')),
  notes        text,
  -- Borrar un ejercicio lo archiva: así el historial y las métricas no se rompen.
  archived     boolean not null default false,
  created_at   timestamptz not null default now(),
  unique (user_id, id)
);
create unique index exercises_name_uniq on public.exercises (user_id, lower(name)) where not archived;

create table public.routines (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (length(trim(name)) between 1 and 60),
  position   smallint not null default 0,
  archived   boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, id)
);

create table public.routine_exercises (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  routine_id  uuid not null,
  exercise_id uuid not null,
  position    smallint not null,
  primary key (routine_id, exercise_id),
  foreign key (user_id, routine_id)  references public.routines  (user_id, id) on delete cascade,
  foreign key (user_id, exercise_id) references public.exercises (user_id, id)
);
create index routine_exercises_exercise_idx on public.routine_exercises (user_id, exercise_id);

create table public.workouts (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date           date not null,
  routine_id     uuid, -- null = entreno libre
  cardio_minutes smallint check (cardio_minutes between 1 and 1000),
  cardio_notes   text,
  general_notes  text,
  created_at     timestamptz not null default now(),
  unique (user_id, id),
  foreign key (user_id, routine_id) references public.routines (user_id, id)
);
create index workouts_user_date_idx on public.workouts (user_id, date desc);

create table public.workout_sets (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout_id     uuid not null,
  exercise_id    uuid not null,
  exercise_order smallint not null, -- orden del ejercicio dentro del entreno
  set_number     smallint not null check (set_number >= 1),
  set_type       text not null default 'working' check (set_type in ('warmup','working')),
  weight_kg      numeric(6,2) not null check (weight_kg >= 0), -- 0 = peso corporal
  reps           smallint not null check (reps between 1 and 200),
  rir            smallint check (rir between 0 and 4),         -- null = no apuntado; 4 = 4 o más
  unique (workout_id, exercise_id, set_number),
  foreign key (user_id, workout_id)  references public.workouts  (user_id, id) on delete cascade,
  foreign key (user_id, exercise_id) references public.exercises (user_id, id)
);
create index workout_sets_exercise_idx on public.workout_sets (user_id, exercise_id);

-- ───────────── Seguridad (RLS) ─────────────

alter table public.exercises         enable row level security;
alter table public.routines          enable row level security;
alter table public.routine_exercises enable row level security;
alter table public.workouts          enable row level security;
alter table public.workout_sets      enable row level security;

-- (select auth.uid()) se evalúa una vez por consulta en lugar de una vez por fila.
create policy "solo el dueño" on public.exercises for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "solo el dueño" on public.routines for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "solo el dueño" on public.routine_exercises for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "solo el dueño" on public.workouts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "solo el dueño" on public.workout_sets for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.exercises, public.routines, public.routine_exercises,
              public.workouts, public.workout_sets from anon;
grant select, insert, update, delete on public.exercises, public.routines, public.routine_exercises,
              public.workouts, public.workout_sets to authenticated;

-- ───────────── Funciones ─────────────
-- "security invoker": se ejecutan con los permisos de quien llama, así que RLS sigue aplicando.
-- Existen para que cada guardado sea una transacción: o entra todo o no entra nada.

-- Idempotente: reenviar el mismo entreno (reintentos sin cobertura) no duplica nada.
create function public.save_workout(p jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.workouts (id, date, routine_id, cardio_minutes, cardio_notes, general_notes, created_at)
  values ((p->>'id')::uuid, (p->>'date')::date, (p->>'routine_id')::uuid, (p->>'cardio_minutes')::smallint,
          p->>'cardio_notes', p->>'general_notes', (p->>'created_at')::timestamptz)
  on conflict (id) do update set
    date = excluded.date, routine_id = excluded.routine_id, cardio_minutes = excluded.cardio_minutes,
    cardio_notes = excluded.cardio_notes, general_notes = excluded.general_notes;

  delete from public.workout_sets where workout_id = (p->>'id')::uuid;

  insert into public.workout_sets
    (id, workout_id, exercise_id, exercise_order, set_number, set_type, weight_kg, reps, rir)
  select s.id, (p->>'id')::uuid, s.exercise_id, s.exercise_order, s.set_number, s.set_type, s.weight_kg, s.reps, s.rir
  from jsonb_to_recordset(p->'sets') as s(id uuid, exercise_id uuid, exercise_order smallint,
    set_number smallint, set_type text, weight_kg numeric, reps smallint, rir smallint);
end $$;

create function public.save_routine(p jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.routines (id, name, position)
  values ((p->>'id')::uuid, p->>'name', (p->>'position')::smallint)
  on conflict (id) do update set name = excluded.name, position = excluded.position;

  delete from public.routine_exercises where routine_id = (p->>'id')::uuid;

  insert into public.routine_exercises (routine_id, exercise_id, position)
  select (p->>'id')::uuid, e.value::uuid, e.ordinality
  from jsonb_array_elements_text(p->'exercise_ids') with ordinality as e;
end $$;

-- Carga el catálogo inicial la primera vez que entras. Si ya tienes ejercicios, no hace nada.
create function public.seed_defaults(p_exercises jsonb, p_routines jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare r jsonb;
begin
  perform pg_advisory_xact_lock(hashtext((select auth.uid())::text));
  if exists (select 1 from public.exercises) then return; end if;

  insert into public.exercises (id, name, muscle_group)
  select e.id, e.name, e.muscle_group
  from jsonb_to_recordset(p_exercises) as e(id uuid, name text, muscle_group text);

  for r in select value from jsonb_array_elements(p_routines) loop
    perform public.save_routine(r);
  end loop;
end $$;

revoke execute on function public.save_workout(jsonb), public.save_routine(jsonb),
  public.seed_defaults(jsonb, jsonb) from public, anon;
grant execute on function public.save_workout(jsonb), public.save_routine(jsonb),
  public.seed_defaults(jsonb, jsonb) to authenticated;

commit;
