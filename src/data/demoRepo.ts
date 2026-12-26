import { today } from '../lib/dates'
import { buildDemoData } from './demoData'
import type { Repo } from './repo'

const readOnly = () => Promise.reject(new Error('Modo demo: puedes probarlo todo, pero no se guarda nada'))

/** Datos ficticios generados en el navegador. No importa nada de Supabase, así que no puede tocarlo. */
export const demoRepo: Repo = {
  load: async () => buildDemoData(today()),
  saveWorkout: readOnly,
  deleteWorkout: readOnly,
  saveExercise: readOnly,
  saveRoutine: readOnly,
  archive: readOnly,
}
