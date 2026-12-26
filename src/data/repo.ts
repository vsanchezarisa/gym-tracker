import type { Exercise, GymData, Routine, Workout } from '../lib/types'

/** Única frontera entre la interfaz y los datos: la implementan Supabase y la demo. */
export interface Repo {
  load(): Promise<GymData>
  saveWorkout(w: Workout): Promise<void>
  deleteWorkout(id: string): Promise<void>
  saveExercise(e: Exercise): Promise<void>
  saveRoutine(r: Routine): Promise<void>
  archive(kind: 'exercises' | 'routines', id: string): Promise<void>
}
