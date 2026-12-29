import { byNewest, lastPerformance } from './analytics'
import { today, toISODate } from './dates'
import { parseNum } from './format'
import type { Drop, GymData, Routine, SetType, Workout, WorkoutSet } from './types'

/** Sesión en curso. Los números se guardan como texto para no pelear con quien escribe "82,". */
export interface DraftDrop {
  weight: string
  reps: string
}
export interface DraftSet {
  id: string
  type: SetType
  weight: string
  reps: string
  rir: number | null
  /** Bajadas de un drop set. Falta en series normales */
  drops?: DraftDrop[]
  done: boolean
}
export interface DraftExercise {
  exercise_id: string
  sets: DraftSet[]
}
export interface Draft {
  id: string
  date: string
  created_at: string
  routine_id: string | null
  /** true si se está corrigiendo un entreno ya guardado */
  editing: boolean
  exercises: DraftExercise[]
  /** Cuándo se marcó la última serie (ms) */
  last_set_at?: number
  /** Solo al corregir un entreno guardado; en uno nuevo se propone al terminar */
  duration_minutes?: string
  cardio_minutes: string
  cardio_notes: string
  general_notes: string
}

const str = (n: number) => String(n).replace('.', ',')

const draftDrops = (s: WorkoutSet): Pick<DraftSet, 'drops'> =>
  s.drops?.length ? { drops: s.drops.map((d) => ({ weight: str(d.weight_kg), reps: String(d.reps) })) } : {}

export const emptySet = (): DraftSet => ({
  id: crypto.randomUUID(), type: 'working', weight: '', reps: '', rir: null, done: false,
})

/**
 * Tantas series como la última vez, ya rellenas con sus valores: repetir una serie es un toque.
 * El RIR no se copia, porque es justo lo que cambia de un día a otro.
 */
export function draftExercise(data: GymData, exerciseId: string, at: { id: string; date: string }): DraftExercise {
  const last = lastPerformance(data.workouts, exerciseId, at)
  const sets = last
    ? last.sets.map((s) => ({ ...emptySet(), weight: str(s.weight_kg), reps: String(s.reps), ...draftDrops(s) }))
    : [emptySet(), emptySet(), emptySet()]
  return { exercise_id: exerciseId, sets }
}

export function newDraft(data: GymData, routine: Routine | null): Draft {
  const at = { id: crypto.randomUUID(), date: today() }
  const active = new Set(data.exercises.filter((e) => !e.archived).map((e) => e.id))
  return {
    ...at,
    created_at: new Date().toISOString(),
    routine_id: routine?.id ?? null,
    editing: false,
    exercises: (routine?.exercise_ids ?? []).filter((id) => active.has(id)).map((id) => draftExercise(data, id, at)),
    cardio_minutes: '',
    cardio_notes: '',
    general_notes: '',
  }
}

export function groupSets(w: Workout): { exercise_id: string; sets: WorkoutSet[] }[] {
  const groups = new Map<string, WorkoutSet[]>()
  for (const s of [...w.sets].sort((a, b) => a.exercise_order - b.exercise_order || a.set_number - b.set_number))
    groups.set(s.exercise_id, [...(groups.get(s.exercise_id) ?? []), s])
  return [...groups].map(([exercise_id, sets]) => ({ exercise_id, sets }))
}

export function draftFromWorkout(w: Workout): Draft {
  return {
    id: w.id,
    date: w.date,
    created_at: w.created_at,
    routine_id: w.routine_id,
    editing: true,
    exercises: groupSets(w).map((g) => ({
      exercise_id: g.exercise_id,
      sets: g.sets.map((s) => ({
        id: s.id, type: s.set_type, weight: str(s.weight_kg), reps: String(s.reps), rir: s.rir, ...draftDrops(s), done: true,
      })),
    })),
    duration_minutes: String(w.duration_minutes ?? ''),
    cardio_minutes: w.cardio_minutes === null ? '' : String(w.cardio_minutes),
    cardio_notes: w.cardio_notes ?? '',
    general_notes: w.general_notes ?? '',
  }
}

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  const out = [...list]
  out.splice(to, 0, ...out.splice(from, 1))
  return out
}

/** Mismos límites que las restricciones de la base de datos, para no encolar algo que rechazará. */
function validLoad(s: DraftDrop): Drop | null {
  const weight = parseNum(s.weight)
  const reps = parseNum(s.reps)
  if (weight === null || weight > 9999 || reps === null) return null
  if (!Number.isInteger(reps) || reps < 1 || reps > 200) return null
  return { weight_kg: Math.round(weight * 100) / 100, reps }
}

/** La serie tal y como se guardará, o null si falta algo. Un drop set va al fallo: no lleva RIR. */
export function validSet(s: DraftSet): (Drop & Pick<WorkoutSet, 'rir'> & { drops: Drop[] | null }) | null {
  const main = validLoad(s)
  if (!main) return null
  if (!s.drops?.length) return { ...main, rir: s.rir, drops: null }
  const drops = s.drops.map(validLoad).filter((d) => d !== null)
  return drops.length === s.drops.length ? { ...main, rir: null, drops } : null
}

/** Mismo tope que la base de datos. */
export const MAX_DROPS = 10

/** Propuesta para la siguiente bajada: un 20 % menos de peso, redondeado hacia abajo, y las mismas repeticiones. */
export function nextDrop(prev: DraftDrop): DraftDrop {
  const weight = parseNum(prev.weight)
  if (weight === null) return { weight: '', reps: prev.reps }
  const step = weight > 20 ? 2.5 : 0.5
  return { weight: str(Math.floor((weight * 0.8) / step) * step), reps: prev.reps }
}

function minutes(text: string | undefined, max: number): number | null {
  const n = Math.round(parseNum(text ?? '') ?? 0)
  return n >= 1 ? Math.min(n, max) : null
}
export const cardioMinutes = (d: Draft) => minutes(d.cardio_minutes, 1000)

const FORGOTTEN = 90 * 60_000

/**
 * Minutos desde que se abrió la sesión. Si hace más de hora y media de la última serie,
 * se da por hecho que se olvidó terminar y se cuenta hasta esa serie.
 * Vacío si se está apuntando un entreno de otro día: ahí el reloj no dice nada.
 */
export function suggestedDuration(d: Draft, now = Date.now()): string {
  if (d.editing) return d.duration_minutes ?? ''
  const start = Date.parse(d.created_at)
  if (toISODate(new Date(start)) !== d.date) return ''
  const end = d.last_set_at && now - d.last_set_at > FORGOTTEN ? d.last_set_at : now
  return String(Math.min(1440, Math.max(1, Math.round((end - start) / 60_000))))
}

/** Solo pasan las series marcadas como hechas. */
export function draftToWorkout(d: Draft): Workout {
  const sets = d.exercises.flatMap((ex, order) =>
    ex.sets
      .filter((s) => s.done)
      .flatMap((s) => {
        const v = validSet(s)
        return v ? [{ s, v }] : []
      })
      .map(({ s, v }, i): WorkoutSet => ({
        id: s.id, exercise_id: ex.exercise_id, exercise_order: order + 1, set_number: i + 1,
        set_type: s.type, ...v,
      })),
  )
  return {
    id: d.id, date: d.date, created_at: d.created_at, routine_id: d.routine_id,
    duration_minutes: minutes(d.duration_minutes, 1440),
    cardio_minutes: cardioMinutes(d),
    cardio_notes: d.cardio_notes.trim() || null,
    general_notes: d.general_notes.trim() || null,
    sets,
  }
}

export function lastWorkoutOf(workouts: Workout[], routineId: string): Workout | undefined {
  return workouts.filter((w) => w.routine_id === routineId).sort(byNewest)[0]
}

/**
 * Marca una serie como hecha y prepara las siguientes del mismo ejercicio:
 * - si están vacías, copia peso y reps;
 * - si la última vez llevaban el mismo peso que esta y hoy lo has cambiado, heredan el peso nuevo.
 */
export function completeSet(ex: DraftExercise, index: number, last: WorkoutSet[]): DraftExercise {
  const cur = ex.sets[index]
  if (!cur) return ex
  // `last` no trae calentamientos; un borrador antiguo sí puede tenerlos.
  const before = (i: number) => last[ex.sets.slice(0, i).filter((s) => s.type === 'working').length]
  return {
    ...ex,
    sets: ex.sets.map((s, i) => {
      if (i === index) return { ...s, done: true }
      if (i < index || s.done || s.type !== cur.type) return s
      const ref = before(i)
      const same = ref && ref.weight_kg === before(index)?.weight_kg && parseNum(s.weight) === ref.weight_kg
      return { ...s, weight: !s.weight || same ? cur.weight : s.weight, reps: s.reps || cur.reps }
    }),
  }
}
