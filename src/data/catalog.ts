import type { Exercise, MuscleGroup, Routine } from '../lib/types'

/** Catálogo inicial. Se usa para tu cuenta la primera vez que entras y para el modo demo. */
const EXERCISES: Record<MuscleGroup, string[]> = {
  Pecho: ['Press banca', 'Press inclinado con mancuernas', 'Aperturas en polea', 'Fondos en paralelas'],
  Espalda: ['Dominadas', 'Remo con barra', 'Jalón al pecho', 'Remo en polea baja', 'Peso muerto'],
  Cuádriceps: ['Sentadilla', 'Prensa', 'Extensión de cuádriceps', 'Zancadas'],
  Isquios: ['Peso muerto rumano', 'Curl femoral tumbado'],
  Glúteo: ['Hip thrust', 'Patada de glúteo en polea'],
  Gemelo: ['Elevación de gemelos de pie', 'Elevación de gemelos sentado'],
  Hombro: ['Press militar', 'Elevaciones laterales', 'Pájaros', 'Face pull'],
  Bíceps: ['Curl con barra', 'Curl inclinado con mancuernas', 'Curl martillo'],
  Tríceps: ['Extensión de tríceps en polea', 'Press francés', 'Extensión sobre la cabeza'],
  Antebrazo: ['Curl de muñeca', 'Curl inverso'],
  Core: ['Elevaciones de piernas', 'Crunch en polea'],
}

const ROUTINES: [string, string[]][] = [
  ['Pecho y Tríceps', ['Press banca', 'Press inclinado con mancuernas', 'Aperturas en polea', 'Extensión de tríceps en polea', 'Press francés']],
  ['Espalda y Bíceps', ['Dominadas', 'Remo con barra', 'Jalón al pecho', 'Curl con barra', 'Curl martillo']],
  ['Pierna', ['Sentadilla', 'Prensa', 'Peso muerto rumano', 'Curl femoral tumbado', 'Extensión de cuádriceps', 'Elevación de gemelos de pie']],
  ['Hombro', ['Press militar', 'Elevaciones laterales', 'Pájaros', 'Face pull']],
  ['Brazo (Bíceps, Tríceps y Antebrazo)', ['Curl con barra', 'Press francés', 'Curl inclinado con mancuernas', 'Extensión sobre la cabeza', 'Curl inverso']],
]

export function buildCatalog(id: () => string = () => crypto.randomUUID()): { exercises: Exercise[]; routines: Routine[] } {
  const exercises = Object.entries(EXERCISES).flatMap(([group, names]) =>
    names.map((name): Exercise => ({ id: id(), name, muscle_group: group as MuscleGroup, notes: null, archived: false })),
  )
  const byName = new Map(exercises.map((e) => [e.name, e.id]))
  const routines = ROUTINES.map(([name, list], position): Routine => ({
    id: id(), name, position, archived: false,
    exercise_ids: list.map((n) => {
      const found = byName.get(n)
      if (!found) throw new Error(`Falta en el catálogo: ${n}`)
      return found
    }),
  }))
  return { exercises, routines }
}
