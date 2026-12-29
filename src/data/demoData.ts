import { addDays } from '../lib/dates'
import type { GymData, Workout, WorkoutSet } from '../lib/types'
import { buildCatalog } from './catalog'

const WEEKS = 14

/** [peso inicial, incremento por semana, reps, series] */
const PLAN: Record<string, [number, number, number, number]> = {
  'Press inclinado con mancuernas': [24, 0.5, 10, 3],
  'Press plano en smith': [60, 1.25, 8, 3],
  'Peck deck': [45, 1, 12, 3],
  'Aperturas elevadas': [12, 0.25, 12, 3],
  'Extensión de tríceps con cuerda': [25, 0.5, 12, 3],
  'Extensión Katana': [10, 0.2, 12, 3],
  'Extensión de tríceps horizontal unilateral': [7, 0.15, 12, 3],
  'Jalón al pecho (agarre neutro)': [55, 0.75, 10, 3],
  'Remo dorsal guiado': [50, 1.25, 10, 3],
  'Jalón al pecho en máquina (agarre supino)': [50, 1, 10, 3],
  'Remo bajo en máquina unilateral': [25, 0.5, 12, 3],
  'Curl araña': [10, 0.2, 12, 3],
  'Curl martillo': [12, 0.25, 12, 3],
  'Curl Bayesian': [9, 0.2, 12, 3],
  Hacka: [80, 2.5, 8, 4],
  'Elevación de gemelos de pie': [60, 1.5, 15, 4],
  'Curl femoral sentado': [40, 0.75, 12, 3],
  'Hip thrust en máquina': [90, 2.5, 10, 3],
  'Máquina de aductores': [45, 1, 15, 3],
  'Extensión de cuádriceps': [45, 1, 12, 3],
  'Elevaciones laterales en máquina': [20, 0.5, 15, 4],
  'Press militar con mancuernas': [18, 0.4, 8, 4],
  Pájaro: [8, 0.2, 15, 3],
  'Elevaciones laterales con mancuernas': [9, 0.25, 15, 3],
  'Curl de bíceps con barra': [27.5, 0.5, 10, 3],
  'Curl martillo con cuerda': [22.5, 0.5, 12, 3],
  'Press francés': [25, 0.5, 10, 3],
}

/** Últimas sesiones preparadas para que la demo enseñe cada tipo de aviso: [peso, reps, RIR]. */
const ENDINGS: Record<string, [number, number, number][]> = {
  'Press militar con mancuernas': [[24, 8, 3], [24, 8, 2], [24, 8, 0]],
  'Remo dorsal guiado': [[65, 10, 2], [65, 9, 1], [62.5, 9, 1]],
  Hacka: [[110, 8, 1], [110, 8, 2], [110, 8, 4]],
  'Elevaciones laterales con mancuernas': [[12, 15, 1], [12, 15, 1], [12, 15, 1], [12, 15, 1]],
}

/** Generador con semilla: la demo enseña siempre los mismos datos, relativos a la fecha de hoy. */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function buildDemoData(todayISO: string): GymData {
  let n = 0
  const id = () => `demo-${++n}`
  const { exercises, routines } = buildCatalog(id)
  const names = new Map(exercises.map((e) => [e.id, e.name]))
  const rand = rng(7)
  const workouts: Workout[] = []
  // Dos rutinas comparten ejercicio (p. ej. curl Bayesian), así que se cuentan sesiones, no semanas.
  const total = new Map<string, number>()
  for (const r of routines) for (const e of r.exercise_ids) total.set(e, (total.get(e) ?? 0) + WEEKS)
  const seen = new Map<string, number>()

  for (let week = 0; week < WEEKS; week++) {
    routines.forEach((routine, r) => {
      const date = addDays(todayISO, -7 * (WEEKS - 1 - week) - (7 - [0, 1, 3, 4, 5][r]!))
      const cardio = r % 2 === 1
      const sets = routine.exercise_ids.flatMap((exId, order): WorkoutSet[] => {
        const name = names.get(exId)!
        const [base, inc, reps, count] = PLAN[name]!
        const session = seen.get(exId) ?? 0
        seen.set(exId, session + 1)
        const ending = ENDINGS[name]
        const fixed = ending?.[session - (total.get(exId)! - ending.length)]
        const step = base < 20 ? 0.5 : 2.5
        const top = fixed?.[0] ?? Math.round((base + inc * week) / step) * step
        const make = (set_number: number, set_type: WorkoutSet['set_type'], weight_kg: number, rp: number, rir: number | null, drops: WorkoutSet['drops'] = null): WorkoutSet =>
          ({ id: id(), exercise_id: exId, exercise_order: order + 1, set_number, set_type, weight_kg, reps: rp, rir, drops })
        // El último ejercicio del día acaba con un drop set.
        const dropAt = !fixed && order === routine.exercise_ids.length - 1 && top > 0 ? count - 1 : -1
        const lower = (f: number) => Math.round((top * f) / step) * step
        return Array.from({ length: count }, (_, i) => {
            const rp = fixed ? fixed[1] - (i > 1 ? 1 : 0) : reps - (i > 1 && rand() > 0.5 ? 1 : 0) + (i === 0 && rand() > 0.7 ? 1 : 0)
            const rir = fixed ? Math.max(0, fixed[2] - i) : Math.max(0, 3 - i - (rand() > 0.6 ? 1 : 0))
            return i === dropAt
              ? make(i + 1, 'working', top, rp, null, [{ weight_kg: lower(0.8), reps: rp - 2 }, { weight_kg: lower(0.6), reps: rp - 1 }])
              : make(i + 1, 'working', top, rp, rir)
          })
      })
      workouts.push({
        id: id(), date, routine_id: routine.id, created_at: `${date}T18:30:00.000Z`,
        duration_minutes: 54 + ((week * 7 + r * 11) % 19) + (cardio ? 20 : 0),
        cardio_minutes: cardio ? 15 + Math.floor(rand() * 4) * 5 : null,
        cardio_notes: cardio ? 'Cinta inclinada al 8 %' : null,
        general_notes: week === WEEKS - 1 && r === 3 ? 'Hombro derecho algo cargado, dormí poco.' : null,
        sets,
      })
    })
  }
  return { exercises, routines, workouts }
}
