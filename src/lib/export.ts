import { byNewest, e1rm } from './analytics'
import { groupSets } from './draft'
import type { GymData } from './types'

const COLUMNS = [
  'workout_id', 'date', 'routine', 'exercise_order', 'exercise', 'muscle_group', 'set_number', 'set_type',
  'weight_kg', 'reps', 'rir', 'volume_kg', 'e1rm_kg',
  'duration_minutes', 'cardio_minutes', 'cardio_notes', 'general_notes',
] as const

const cell = (v: string | number | null | undefined) => {
  const s = v == null ? '' : String(v)
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
}
const round = (n: number) => Math.round(n * 100) / 100

/**
 * Formato largo: una fila por serie, con los datos del entreno repetidos.
 * Un entreno solo de cardio ocupa una fila con las columnas de serie vacías.
 */
export function toCSV(data: GymData): string {
  const exercises = new Map(data.exercises.map((e) => [e.id, e]))
  const routines = new Map(data.routines.map((r) => [r.id, r.name]))
  const rows: string[] = [COLUMNS.join(',')]
  for (const w of [...data.workouts].sort(byNewest).reverse()) {
    const head = [w.id, w.date, w.routine_id ? (routines.get(w.routine_id) ?? null) : null]
    const tail = [w.duration_minutes, w.cardio_minutes, w.cardio_notes, w.general_notes]
    const sets = groupSets(w).flatMap((g) => g.sets)
    if (!sets.length) rows.push([...head, ...Array<null>(10).fill(null), ...tail].map(cell).join(','))
    for (const s of sets) {
      const ex = exercises.get(s.exercise_id)
      rows.push([
        ...head, s.exercise_order, ex?.name ?? null, ex?.muscle_group ?? null, s.set_number, s.set_type,
        s.weight_kg, s.reps, s.rir, round(s.weight_kg * s.reps), round(e1rm(s)), ...tail,
      ].map(cell).join(','))
    }
  }
  return rows.join('\n') + '\n'
}

export function toJSON(data: GymData): string {
  const workouts = [...data.workouts].sort(byNewest).reverse()
  return JSON.stringify({ exported_at: new Date().toISOString(), ...data, workouts }, null, 2)
}

export function download(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
