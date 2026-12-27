import { plateAt } from '../lib/colors'
import type { Exercise, MuscleGroup, Routine } from '../lib/types'

/** Catálogo inicial. Se usa para tu cuenta la primera vez que entras y para el modo demo. */
const EXERCISES: Record<MuscleGroup, string[]> = {
  Pecho: [
    'Press inclinado con mancuernas', 'Press plano en smith', 'Peck deck', 'Aperturas elevadas',
    'Press banca', 'Press banca en máquina', 'Press plano en máquina', 'Press inclinado en smith', 'Press inclinado en máquina',
    'Aperturas en polea', 'Aperturas en polea baja', 'Aperturas en máquina', 'Fondos en paralelas',
  ],
  Espalda: [
    'Jalón al pecho (agarre neutro)', 'Remo dorsal guiado', 'Jalón al pecho en máquina (agarre supino)', 'Remo bajo en máquina unilateral',
    'Dominadas', 'Dominadas asistidas', 'Jalón al pecho (agarre prono)', 'Remo en máquina unilateral', 'Remo en T', 'Remo con barra', 'Peso muerto',
  ],
  Cuádriceps: ['Hacka', 'Extensión de cuádriceps', 'Sentadilla', 'Prensa'],
  Isquios: ['Curl femoral sentado', 'Curl femoral de pie', 'Curl femoral tumbado', 'Peso muerto rumano'],
  Glúteo: ['Hip thrust en máquina', 'Hip thrust', 'Máquina de aductores', 'Patada de glúteo en polea'],
  Gemelo: ['Elevación de gemelos de pie', 'Elevación de gemelos sentado'],
  Hombro: [
    'Elevaciones laterales en máquina', 'Press militar con mancuernas', 'Pájaro', 'Elevaciones laterales con mancuernas',
    'Elevaciones laterales en polea', 'Press militar en máquina', 'Press militar en smith', 'Face pull',
  ],
  Bíceps: [
    'Curl araña', 'Curl martillo', 'Curl Bayesian', 'Curl de bíceps con barra', 'Curl martillo con cuerda',
    'Curl de bíceps con mancuernas', 'Curl de bíceps inclinado',
  ],
  Tríceps: [
    'Extensión de tríceps con cuerda', 'Extensión de tríceps con agarre V', 'Extensión Katana', 'Extensión de tríceps horizontal unilateral',
    'Press francés', 'Extensión sobre la cabeza con mancuerna unilateral',
  ],
  Antebrazo: ['Curl de muñeca', 'Curl inverso'],
  Core: ['Elevaciones de piernas', 'Crunch en polea', 'Crunch abdominal en máquina'],
}

const ROUTINES: [string, string[]][] = [
  ['Pecho y Tríceps', [
    'Press inclinado con mancuernas', 'Press plano en smith', 'Peck deck', 'Aperturas elevadas',
    'Extensión de tríceps con cuerda', 'Extensión Katana', 'Extensión de tríceps horizontal unilateral',
  ]],
  ['Espalda y Bíceps', [
    'Jalón al pecho (agarre neutro)', 'Remo dorsal guiado', 'Jalón al pecho en máquina (agarre supino)', 'Remo bajo en máquina unilateral',
    'Curl araña', 'Curl martillo', 'Curl Bayesian',
  ]],
  ['Pierna', [
    'Hacka', 'Elevación de gemelos de pie', 'Curl femoral sentado', 'Hip thrust en máquina', 'Máquina de aductores', 'Extensión de cuádriceps',
  ]],
  ['Hombro', ['Elevaciones laterales en máquina', 'Press militar con mancuernas', 'Pájaro', 'Elevaciones laterales con mancuernas']],
  ['Brazo (Bíceps y Tríceps)', [
    'Curl de bíceps con barra', 'Curl martillo con cuerda', 'Curl Bayesian',
    'Press francés', 'Extensión Katana', 'Extensión de tríceps horizontal unilateral',
  ]],
]

export function buildCatalog(id: () => string = () => crypto.randomUUID()): { exercises: Exercise[]; routines: Routine[] } {
  const exercises = Object.entries(EXERCISES).flatMap(([group, names]) =>
    names.map((name): Exercise => ({ id: id(), name, muscle_group: group as MuscleGroup, notes: null, archived: false })),
  )
  const byName = new Map(exercises.map((e) => [e.name, e.id]))
  const routines = ROUTINES.map(([name, list], position): Routine => ({
    id: id(), name, position, color: plateAt(position), archived: false,
    exercise_ids: list.map((n) => {
      const found = byName.get(n)
      if (!found) throw new Error(`Falta en el catálogo: ${n}`)
      return found
    }),
  }))
  return { exercises, routines }
}
