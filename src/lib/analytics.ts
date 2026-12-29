import { addDays, weekStart } from './dates'
import { rirLabel } from './format'
import type { Exercise, MuscleGroup, Workout, WorkoutSet } from './types'

/** Más reciente primero; dos entrenos del mismo día se ordenan por hora de creación. */
export function byNewest(a: Workout, b: Workout): number {
  return b.date.localeCompare(a.date) || Date.parse(b.created_at) - Date.parse(a.created_at)
}

/** Series de la última vez que se hizo el ejercicio, antes del entreno indicado. Sin calentamientos antiguos. */
export function lastPerformance(
  workouts: Workout[],
  exerciseId: string,
  before: { id: string; date: string },
): { date: string; sets: WorkoutSet[] } | null {
  for (const w of [...workouts].sort(byNewest)) {
    if (w.id === before.id || w.date > before.date) continue
    const sets = working(w).filter((s) => s.exercise_id === exerciseId)
    if (sets.length) return { date: w.date, sets: sets.sort((a, b) => a.set_number - b.set_number) }
  }
  return null
}

const working = (w: Workout) => w.sets.filter((s) => s.set_type === 'working')

// ───────────── Tonelaje ─────────────

/** kg × reps de una serie, con las bajadas si es un drop set. */
export const setVolume = (s: Pick<WorkoutSet, 'weight_kg' | 'reps' | 'drops'>) =>
  (s.drops ?? []).reduce((t, d) => t + d.weight_kg * d.reps, s.weight_kg * s.reps)

/** Peso total levantado, sin contar el calentamiento. */
export const totalVolume = (sets: Pick<WorkoutSet, 'set_type' | 'weight_kg' | 'reps' | 'drops'>[]) =>
  sets.reduce((t, s) => t + (s.set_type === 'working' ? setVolume(s) : 0), 0)

export interface WeekVolume {
  week: string
  total: number
  byMuscle: Partial<Record<MuscleGroup, number>>
}

/** Tonelaje (kg × reps, sin calentamiento) de las últimas `weeks` semanas, incluidas las vacías. */
export function weeklyVolume(workouts: Workout[], exercises: Exercise[], weeks: number, todayISO: string): WeekVolume[] {
  const muscle = new Map(exercises.map((e) => [e.id, e.muscle_group]))
  const current = weekStart(todayISO)
  const out = new Map<string, WeekVolume>()
  for (let i = weeks - 1; i >= 0; i--) {
    const week = addDays(current, -7 * i)
    out.set(week, { week, total: 0, byMuscle: {} })
  }
  for (const w of workouts) {
    const bucket = out.get(weekStart(w.date))
    if (!bucket) continue
    for (const s of working(w)) {
      const m = muscle.get(s.exercise_id)
      if (!m) continue
      const v = setVolume(s)
      bucket.total += v
      bucket.byMuscle[m] = (bucket.byMuscle[m] ?? 0) + v
    }
  }
  return [...out.values()]
}

// ───────────── 1RM estimado ─────────────

/**
 * Epley usando las repeticiones que podrías haber hecho (reps + RIR).
 * Sin RIR apuntado se asume 0, que es la estimación prudente. De un drop set solo cuenta el peso inicial.
 */
export function e1rm(s: Pick<WorkoutSet, 'weight_kg' | 'reps' | 'rir'>): number {
  const possible = s.reps + (s.rir ?? 0)
  return possible <= 1 ? s.weight_kg : s.weight_kg * (1 + possible / 30)
}

export interface ExerciseSession {
  workoutId: string
  date: string
  best: WorkoutSet
  e1rm: number
}

/** Mejor serie efectiva de cada entreno, de más antigua a más reciente. */
export function exerciseSessions(workouts: Workout[], exerciseId: string): ExerciseSession[] {
  const out: ExerciseSession[] = []
  for (const w of [...workouts].sort(byNewest).reverse()) {
    let best: WorkoutSet | null = null
    for (const s of working(w)) {
      if (s.exercise_id !== exerciseId) continue
      if (!best || e1rm(s) > e1rm(best) || (e1rm(s) === e1rm(best) && s.weight_kg > best.weight_kg)) best = s
    }
    if (best) out.push({ workoutId: w.id, date: w.date, best, e1rm: e1rm(best) })
  }
  return out
}

// ───────────── Alertas ─────────────

export type AlertKind = 'fatigue' | 'decline' | 'stall' | 'ready'
export interface ExerciseAlert {
  exerciseId: string
  kind: AlertKind
  detail: string
}

const WINDOW = 3 // sesiones seguidas que hacen falta para avisar

/**
 * Compara las últimas sesiones de un ejercicio:
 * - fatigue: mismo peso y reps, pero el RIR baja (cuesta más hacer lo mismo).
 * - ready:   mismo peso y reps, y el RIR sube (sobra margen: toca subir peso).
 * - decline: el 1RM estimado cae sesión tras sesión, al menos un 2 % en total.
 * - stall:   en las tres últimas no se supera (más de un 1 %) la sesión anterior a ellas.
 */
export function detectAlert(sessions: ExerciseSession[]): Omit<ExerciseAlert, 'exerciseId'> | null {
  const last = sessions.slice(-WINDOW)
  const first = last[0]
  const end = last[last.length - 1]
  if (last.length < WINDOW || !first || !end) return null

  const sameLoad = last.every((s) => s.best.weight_kg === first.best.weight_kg && s.best.reps === first.best.reps)
  const rirs = last.map((s) => s.best.rir)
  if (sameLoad && rirs.every((r): r is number => r !== null)) {
    const never = (bad: (a: number, b: number) => boolean) => rirs.every((r, i) => i === 0 || !bad(rirs[i - 1]!, r))
    const from = rirs[0]!
    const to = rirs[rirs.length - 1]!
    if (to < from && never((a, b) => b > a))
      return { kind: 'fatigue', detail: `Mismo peso y reps, pero el RIR ha bajado de ${rirLabel(from)} a ${rirLabel(to)}` }
    if (to > from && never((a, b) => b < a))
      return { kind: 'ready', detail: `Mismo peso y reps con el RIR subiendo de ${rirLabel(from)} a ${rirLabel(to)}: prueba a cargar más` }
  }

  if (last.every((s, i) => i === 0 || s.e1rm < last[i - 1]!.e1rm) && end.e1rm <= first.e1rm * 0.98) {
    const pct = Math.round((1 - end.e1rm / first.e1rm) * 100)
    return { kind: 'decline', detail: `El 1RM estimado cae un ${pct} % en ${WINDOW} sesiones` }
  }

  const reference = sessions[sessions.length - WINDOW - 1]
  if (reference && Math.max(...last.map((s) => s.e1rm)) <= reference.e1rm * 1.01)
    return { kind: 'stall', detail: `${WINDOW} sesiones seguidas sin mejorar el 1RM estimado` }

  return null
}

const SEVERITY: Record<AlertKind, number> = { decline: 0, fatigue: 1, stall: 2, ready: 3 }

/** Solo ejercicios activos y entrenados en las últimas 5 semanas: lo demás ya no es accionable. */
export function allAlerts(workouts: Workout[], exercises: Exercise[], todayISO: string): ExerciseAlert[] {
  const since = addDays(todayISO, -35)
  return exercises
    .filter((e) => !e.archived)
    .flatMap((e) => {
      const sessions = exerciseSessions(workouts, e.id)
      const end = sessions[sessions.length - 1]
      if (!end || end.date < since) return []
      const alert = detectAlert(sessions)
      return alert ? [{ exerciseId: e.id, ...alert }] : []
    })
    .sort((a, b) => SEVERITY[a.kind] - SEVERITY[b.kind])
}
