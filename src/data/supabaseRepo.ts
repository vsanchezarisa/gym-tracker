import { createClient } from '@supabase/supabase-js'
import type { Exercise, GymData, Routine, Workout, WorkoutSet } from '../lib/types'
import { buildCatalog } from './catalog'
import type { Repo } from './repo'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** null si faltan las variables de entorno: la app arranca igual, solo con el modo demo. */
export const supabase = url && key ? createClient(url, key) : null

function db() {
  if (!supabase) throw new Error('Supabase no está configurado')
  return supabase
}

function check(error: { message: string; code?: string } | null) {
  if (!error) return
  if (error.code === '23505') throw new Error('Ya existe uno con ese nombre')
  if (/fetch|network/i.test(error.message)) throw new Error('Sin conexión. Inténtalo cuando tengas cobertura')
  throw new Error(error.message)
}

/**
 * Sin sesión válida, RLS no da error: devuelve cero filas. Comprobarla antes evita
 * confundir "sesión caducada sin cobertura" con "no tienes entrenos" y machacar la copia local.
 */
async function requireSession() {
  const { data, error } = await db().auth.getSession()
  check(error)
  if (!data.session) throw new Error('Sesión caducada')
}

const PAGE = 1000 // Supabase corta en 1000 filas por petición, sin avisar

async function all<T>(table: string, columns: string, orderBy: string[]): Promise<T[]> {
  const out: T[] = []
  for (;;) {
    let q = db().from(table).select(columns)
    for (const c of orderBy) q = q.order(c)
    const { data, error } = await q.range(out.length, out.length + PAGE - 1)
    check(error)
    const rows = (data ?? []) as T[]
    out.push(...rows)
    if (rows.length < PAGE) return out
  }
}

async function fetchAll(): Promise<GymData> {
  const [exercises, routines, links, workouts, sets] = await Promise.all([
    all<Exercise>('exercises', 'id,name,muscle_group,notes,archived', ['name', 'id']),
    all<Omit<Routine, 'exercise_ids'>>('routines', 'id,name,position,color,archived', ['position', 'id']),
    all<{ routine_id: string; exercise_id: string }>('routine_exercises', 'routine_id,exercise_id', ['routine_id', 'position', 'exercise_id']),
    all<Omit<Workout, 'sets'>>('workouts', 'id,date,routine_id,duration_minutes,cardio_minutes,cardio_notes,general_notes,created_at', ['date', 'id']),
    all<WorkoutSet & { workout_id: string }>('workout_sets', 'id,workout_id,exercise_id,exercise_order,set_number,set_type,weight_kg,reps,rir,drops', ['id']),
  ])
  const byWorkout = Map.groupBy(sets, (s) => s.workout_id)
  return {
    exercises,
    routines: routines.map((r) => ({
      ...r,
      exercise_ids: links.filter((l) => l.routine_id === r.id).map((l) => l.exercise_id),
    })),
    workouts: workouts.map((w) => ({
      ...w,
      sets: (byWorkout.get(w.id) ?? []).map(({ workout_id: _, ...s }) => s),
    })),
  }
}

export const supabaseRepo: Repo = {
  async load() {
    await requireSession()
    const data = await fetchAll()
    if (data.exercises.length) return data
    const seed = buildCatalog()
    check((await db().rpc('seed_defaults', { p_exercises: seed.exercises, p_routines: seed.routines })).error)
    return fetchAll()
  },
  async saveWorkout(w) {
    await requireSession()
    check((await db().rpc('save_workout', { p: w })).error)
  },
  async deleteWorkout(id) {
    await requireSession()
    check((await db().from('workouts').delete().eq('id', id)).error)
  },
  async saveExercise(e) {
    await requireSession()
    check((await db().from('exercises').upsert(e)).error)
  },
  async saveRoutine(r) {
    await requireSession()
    check((await db().rpc('save_routine', { p: r })).error)
  },
  async archive(kind, id) {
    await requireSession()
    check((await db().from(kind).update({ archived: true }).eq('id', id)).error)
  },
}
