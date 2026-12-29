// Ejecuta la migración real en un PostgreSQL embebido, imitando los roles de Supabase.
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { buildCatalog } from '../src/data/catalog'
import { plateAt } from '../src/lib/colors'
import { MUSCLE_GROUPS } from '../src/lib/types'

const ANA = '00000000-0000-0000-0000-00000000000a'
const BOB = '00000000-0000-0000-0000-00000000000b'
let pg: PGlite

async function as<T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
  return pg.transaction(async (tx) => {
    await tx.query(`select set_config('test.uid', $1, true)`, [user ?? ''])
    await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`)
    return (await tx.query<T>(sql, params)).rows
  })
}
const count = async (user: string, table: string) => (await as<{ n: number }>(user, `select count(*)::int n from ${table}`))[0]!.n

const seed = buildCatalog()
const seedArgs = [JSON.stringify(seed.exercises), JSON.stringify(seed.routines)]
const workout = {
  id: crypto.randomUUID(), date: '2026-01-05', routine_id: seed.routines[0]!.id, created_at: '2026-01-05T18:00:00Z',
  duration_minutes: 62, cardio_minutes: null, cardio_notes: null, general_notes: null,
  sets: [1, 2].map((n) => ({
    id: crypto.randomUUID(), exercise_id: seed.exercises[0]!.id, exercise_order: 1, set_number: n,
    set_type: 'working', weight_kg: 82.5, reps: 8, rir: n === 1 ? 2 : null,
  })),
}

beforeAll(async () => {
  pg = new PGlite()
  await pg.exec(`
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create role anon; create role authenticated;
    grant usage on schema public, auth to anon, authenticated;
    insert into auth.users values ('${ANA}'), ('${BOB}');`)
  // Peor caso: alguien con la primera versión de 0001, sin Glúteo ni Gemelo, y que ejecuta 0002 dos veces.
  await pg.exec(readFileSync('supabase/migrations/0001_init.sql', 'utf8').replace("'Glúteo','Gemelo',", ''))
  for (let i = 0; i < 2; i++) await pg.exec(readFileSync('supabase/migrations/0002_duracion_y_musculos.sql', 'utf8'))
  await as(ANA, 'select seed_defaults($1, $2)', seedArgs)
  await as(ANA, 'select save_workout($1)', [JSON.stringify(workout)])
}, 60_000)

describe('esquema y RLS', () => {
  it('carga las 5 rutinas en orden y no duplica al repetir', async () => {
    await as(ANA, 'select seed_defaults($1, $2)', seedArgs)
    expect(await count(ANA, 'exercises')).toBe(seed.exercises.length)
    expect((await as<{ name: string }>(ANA, 'select name from routines order by position')).map((r) => r.name))
      .toEqual(seed.routines.map((r) => r.name))
    const ids = await as<{ exercise_id: string }>(ANA, 'select exercise_id from routine_exercises where routine_id = $1 order by position', [seed.routines[2]!.id])
    expect(ids.map((r) => r.exercise_id)).toEqual(seed.routines[2]!.exercise_ids)
  })
  it('reenviar un entreno no lo duplica', async () => {
    await as(ANA, 'select save_workout($1)', [JSON.stringify(workout)])
    expect(await as(ANA, 'select duration_minutes from workouts')).toEqual([{ duration_minutes: 62 }])
    expect(await count(ANA, 'workout_sets')).toBe(2)
  })
  it('otro usuario no ve, no modifica ni sobrescribe nada', async () => {
    for (const t of ['exercises', 'routines', 'routine_exercises', 'workouts', 'workout_sets']) expect(await count(BOB, t)).toBe(0)
    await as(BOB, 'delete from workouts')
    await as(BOB, `update exercises set name = 'x'`)
    await expect(as(BOB, 'select save_workout($1)', [JSON.stringify(workout)])).rejects.toThrow()
    expect(await count(ANA, 'workout_sets')).toBe(2)
    expect(await as(ANA, `select 1 from exercises where name = 'x'`)).toEqual([])
  })
  it('no se puede escribir a nombre de otro ni usar sus ejercicios', async () => {
    await expect(as(BOB, `insert into exercises (user_id, name, muscle_group) values ('${ANA}', 'x', 'Core')`)).rejects.toThrow(/row-level security/)
    const w = { ...workout, id: crypto.randomUUID(), routine_id: null, sets: workout.sets.map((s) => ({ ...s, id: crypto.randomUUID() })) }
    await expect(as(BOB, 'select save_workout($1)', [JSON.stringify(w)])).rejects.toThrow(/foreign key/)
    expect(await count(BOB, 'workouts')).toBe(0) // transacción completa deshecha
  })
  it('sin iniciar sesión no hay acceso', async () => {
    await expect(as(null, 'select * from exercises')).rejects.toThrow(/permission denied/)
    await expect(as(null, 'select save_workout($1)', [JSON.stringify(workout)])).rejects.toThrow(/permission denied/)
  })
  it('valida RIR', async () => {
    await expect(as(ANA, 'update workout_sets set rir = 5')).rejects.toThrow(/check constraint/)
  })
  it('borrar un entreno borra sus series; borrar la cuenta borra todo', async () => {
    await as(ANA, 'delete from workouts where id = $1', [workout.id])
    expect(await count(ANA, 'workout_sets')).toBe(0)
    await as(ANA, 'select save_workout($1)', [JSON.stringify(workout)])
    await pg.query('delete from auth.users where id = $1', [ANA])
    expect(await count(ANA, 'exercises')).toBe(0)
  })
})

it('la base de datos acepta todos los grupos musculares de la app', async () => {
  for (const g of MUSCLE_GROUPS) await as(BOB, 'insert into exercises (name, muscle_group) values ($1, $1)', [g])
  expect(await count(BOB, 'exercises')).toBe(MUSCLE_GROUPS.length)
})

it('0003 actualiza el catálogo de una cuenta existente sin perder sus series', async () => {
  const CAI = '00000000-0000-0000-0000-00000000000c'
  await pg.query('insert into auth.users values ($1)', [CAI])
  const old: [string, string][] = [
    ['Jalón al pecho', 'Espalda'], ['Jalón al pecho (agarre neutro)', 'Espalda'], ['Remo en polea baja', 'Espalda'], ['Zancadas', 'Cuádriceps'],
    ['Press militar', 'Hombro'], ['Press militar en smith', 'Hombro'], ['Extensión de tríceps', 'Tríceps'], ['Extensión sobre la cabeza', 'Tríceps'],
  ]
  for (const e of old) await as(CAI, 'insert into exercises (name, muscle_group) values ($1, $2)', e)
  const [press] = await as<{ id: string }>(CAI, `select id from exercises where name = 'Press militar'`)
  const w = { ...workout, id: crypto.randomUUID(), routine_id: null, sets: [{ ...workout.sets[0]!, id: crypto.randomUUID(), exercise_id: press!.id }] }
  await as(CAI, 'select save_workout($1)', [JSON.stringify(w)])

  for (let i = 0; i < 2; i++) await pg.exec(readFileSync('supabase/migrations/0003_catalogo.sql', 'utf8'))

  const active = (await as<{ name: string }>(CAI, 'select name from exercises where not archived')).map((r) => r.name)
  expect(active.sort()).toEqual([
    'Jalón al pecho (agarre prono)', 'Jalón al pecho (agarre neutro)', 'Press militar en smith', 'Extensión de tríceps con cuerda',
    'Extensión de tríceps con agarre V', 'Extensión sobre la cabeza con mancuerna unilateral', 'Crunch abdominal en máquina',
  ].sort())
  for (const name of active) expect(seed.exercises.map((e) => e.name)).toContain(name)
  expect(await count(CAI, 'workout_sets')).toBe(1)
})

it('0004 fija el color que ya tenía cada rutina y guarda el que elijas', async () => {
  const DAN = '00000000-0000-0000-0000-00000000000d'
  await pg.query('insert into auth.users values ($1)', [DAN])
  const ids = Array.from({ length: 6 }, () => crypto.randomUUID())
  const save = (i: number, extra = {}) => as(DAN, 'select save_routine($1)', [JSON.stringify({ id: ids[i], name: `R${i}`, position: i, exercise_ids: [], ...extra })])
  const colors = async () => (await as<{ color: string | null }>(DAN, 'select color from routines order by position')).map((r) => r.color)
  for (let i = 0; i < 6; i++) await save(i)

  for (let i = 0; i < 2; i++) await pg.exec(readFileSync('supabase/migrations/0004_color_rutinas.sql', 'utf8'))
  const before = [0, 1, 2, 3, 4, 0].map(plateAt)
  expect(await colors()).toEqual(before)

  await save(5, { color: plateAt(8) })
  await save(0) // app antigua, sin color
  expect(await colors()).toEqual([...before.slice(0, 5), plateAt(8)])
  await expect(save(1, { color: 'rojo' })).rejects.toThrow(/check constraint/)
})

it('0005 guarda los drops, acepta series sin ellos y rechaza los que no valen', async () => {
  const EVA = '00000000-0000-0000-0000-00000000000e'
  await pg.query('insert into auth.users values ($1)', [EVA])
  const exercise_id = crypto.randomUUID()
  await as(EVA, `insert into exercises (id, name, muscle_group) values ($1, 'Curl', 'Bíceps')`, [exercise_id])
  for (let i = 0; i < 2; i++) await pg.exec(readFileSync('supabase/migrations/0005_drop_sets.sql', 'utf8'))

  const id = crypto.randomUUID()
  const save = (...drops: unknown[]) => as(EVA, 'select save_workout($1)', [JSON.stringify({
    ...workout, id, routine_id: null,
    sets: drops.map((d, i) => ({ ...workout.sets[0]!, id: crypto.randomUUID(), exercise_id, set_number: i + 1, drops: d })),
  })])
  const good = [{ weight_kg: 62.5, reps: 6 }, { weight_kg: 0, reps: 10 }]
  await save(good, null, undefined) // undefined: app antigua, que no manda el campo
  expect((await as(EVA, 'select drops from workout_sets order by set_number')).map((r) => r.drops)).toEqual([good, null, null])
  for (const bad of [[], {}, [{ weight_kg: 60 }], [{ weight_kg: 60, reps: 0 }], [good[0], { weight_kg: -1, reps: 5 }], [{ weight_kg: 'x', reps: 5 }]])
    await expect(save(bad), JSON.stringify(bad)).rejects.toThrow()
  expect(await count(EVA, 'workout_sets')).toBe(3)
})
