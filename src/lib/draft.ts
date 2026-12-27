import { byNewest, lastPerformance } from './analytics'
import { today, toISODate } from './dates'
import { parseNum } from './format'
import type { GymData, Routine, SetType, Workout, WorkoutSet } from './types'

/** Sesión en curso. Los números se guardan como texto para no pelear con quien escribe "82,". */
export interface DraftSet {
  id: string
  type: SetType
  weight: string
  reps: string
  rir: number | null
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

export const emptySet = (type: SetType = 'working'): DraftSet => ({
  id: crypto.randomUUID(), type, weight: '', reps: '', rir: null, done: false,
})

/**
 * Tantas series como la última vez, ya rellenas con sus valores: repetir una serie es un toque.
 * El RIR no se copia, porque es justo lo que cambia de un día a otro.
 */
export function draftExercise(data: GymData, exerciseId: string, at: { id: string; date: string }): DraftExercise {
  const last = lastPerformance(data.workouts, exerciseId, at)
  const sets = last
    ? last.sets.map((s) => ({ ...emptySet(s.set_type), weight: str(s.weight_kg), reps: String(s.reps) }))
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
        id: s.id, type: s.set_type, weight: str(s.weight_kg), reps: String(s.reps), rir: s.rir, done: true,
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
export function validSet(s: DraftSet): { weight_kg: number; reps: number } | null {
  const weight = parseNum(s.weight)
  const reps = parseNum(s.reps)
  if (weight === null || weight > 9999 || reps === null) return null
  if (!Number.isInteger(reps) || reps < 1 || reps > 200) return null
  return { weight_kg: Math.round(weight * 100) / 100, reps }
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
        set_type: s.type, ...v, rir: s.rir,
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
  return {
    ...ex,
    sets: ex.sets.map((s, i) => {
      if (i === index) return { ...s, done: true }
      if (i < index || s.done || s.type !== cur.type) return s
      const same = last[i] && last[index] && last[i].weight_kg === last[index].weight_kg
        && parseNum(s.weight) === last[i].weight_kg
      return { ...s, weight: !s.weight || same ? cur.weight : s.weight, reps: s.reps || cur.reps }
    }),
  }
}
