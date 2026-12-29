// Interfaces 1:1 con las tablas de supabase/migrations/0001_init.sql

export const MUSCLE_GROUPS = [
  'Pecho', 'Espalda', 'Cuádriceps', 'Isquios', 'Glúteo', 'Gemelo', 'Hombro', 'Bíceps', 'Tríceps', 'Antebrazo', 'Core',
] as const
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number]

/** `warmup` ya no se puede apuntar, pero sigue en entrenos antiguos. */
export type SetType = 'warmup' | 'working'

/** Una bajada de peso dentro de un drop set. */
export interface Drop {
  weight_kg: number
  reps: number
}

export interface Exercise {
  id: string
  name: string
  muscle_group: MuscleGroup
  notes: string | null
  archived: boolean
}

/** `routines` + sus `routine_exercises`, ya ordenados. */
export interface Routine {
  id: string
  name: string
  position: number
  /** Disco con el que se pinta, #rrggbb. null = según su orden */
  color: string | null
  archived: boolean
  exercise_ids: string[]
}

export interface WorkoutSet {
  id: string
  exercise_id: string
  exercise_order: number
  set_number: number
  set_type: SetType
  weight_kg: number
  reps: number
  rir: number | null
  /** Bajadas tras el peso inicial. Sin ellas (null, o ausente en copias antiguas) es una serie normal */
  drops?: Drop[] | null
}

/** `workouts` + sus `workout_sets`. */
export interface Workout {
  id: string
  /** Fecha local, YYYY-MM-DD */
  date: string
  routine_id: string | null
  duration_minutes: number | null
  cardio_minutes: number | null
  cardio_notes: string | null
  general_notes: string | null
  /** Hora de inicio */
  created_at: string
  sets: WorkoutSet[]
}

export interface GymData {
  exercises: Exercise[]
  routines: Routine[]
  workouts: Workout[]
}
