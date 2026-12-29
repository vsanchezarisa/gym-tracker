import { describe, expect, it } from 'vitest'
import { totalVolume, allAlerts, detectAlert, e1rm, exerciseSessions, lastPerformance, weeklyVolume } from '../src/lib/analytics'
import { weekStart } from '../src/lib/dates'
import type { Exercise, Workout, WorkoutSet } from '../src/lib/types'
import { buildDemoData } from '../src/data/demoData'

const set = (weight_kg: number, reps: number, rir: number | null, extra: Partial<WorkoutSet> = {}): WorkoutSet =>
  ({ id: crypto.randomUUID(), exercise_id: 'a', exercise_order: 1, set_number: 1, set_type: 'working', weight_kg, reps, rir, ...extra })
const workout = (date: string, sets: WorkoutSet[], id = date): Workout =>
  ({ id, date, routine_id: null, duration_minutes: null, cardio_minutes: null, cardio_notes: null, general_notes: null, created_at: `${date}T10:00:00Z`, sets })
const alertFor = (...tops: [number, number, number | null][]) =>
  detectAlert(exerciseSessions(tops.map((t, i) => workout(`2026-01-0${i + 1}`, [set(...t)])), 'a'))?.kind ?? null

describe('e1rm', () => {
  it('aplica Epley sobre reps + RIR', () => {
    expect(e1rm(set(100, 5, 1))).toBeCloseTo(120)
    expect(e1rm(set(100, 6, null))).toBeCloseTo(120)
    expect(e1rm(set(100, 1, 0))).toBe(100)
  })
})

describe('tonelaje', () => {
  it('agrupa por semana (lunes) y músculo, ignora calentamiento y mantiene semanas vacías', () => {
    expect(weekStart('2026-01-04')).toBe('2025-12-29') // domingo
    expect(weekStart('2026-01-05')).toBe('2026-01-05') // lunes
    const ex: Exercise[] = [{ id: 'a', name: 'A', muscle_group: 'Pecho', notes: null, archived: false }]
    const v = weeklyVolume([
      workout('2026-01-05', [set(100, 5, 1), set(50, 10, null, { set_type: 'warmup' })]),
      workout('2026-01-11', [set(100, 1, 1)]),
      workout('2025-12-22', [set(10, 10, 1)]),
    ], ex, 3, '2026-01-11')
    expect(v.map((w) => [w.week, w.total])).toEqual([['2025-12-22', 100], ['2025-12-29', 0], ['2026-01-05', 600]])
    expect(v[2]!.byMuscle).toEqual({ Pecho: 600 })
  })
})

it('un drop set suma todas sus bajadas al tonelaje, pero no al 1RM', () => {
  const s = set(100, 5, null, { drops: [{ weight_kg: 80, reps: 5 }, { weight_kg: 60, reps: 10 }] })
  expect(totalVolume([s])).toBe(1500)
  expect(e1rm(s)).toBe(e1rm(set(100, 5, null)))
})

describe('alertas', () => {
  it('fatiga: mismo peso y reps con RIR a la baja', () => expect(alertFor([80, 8, 3], [80, 8, 2], [80, 8, 0])).toBe('fatigue'))
  it('RIR al alza no es fatiga, es margen', () => expect(alertFor([80, 8, 1], [80, 8, 2], [80, 8, 3])).toBe('ready'))
  it('caída de rendimiento', () => expect(alertFor([80, 8, 1], [80, 7, 1], [77.5, 7, 1])).toBe('decline'))
  it('estancamiento', () => expect(alertFor([80, 8, 1], [80, 8, 1], [80, 8, 1], [80, 8, 1])).toBe('stall'))
  it('progresar no avisa', () => expect(alertFor([80, 8, 1], [82.5, 8, 1], [85, 8, 1], [87.5, 8, 1])).toBeNull())
  it('dos sesiones no bastan', () => expect(alertFor([80, 8, 3], [80, 8, 0])).toBeNull())
  it('la demo enseña los cuatro tipos', () => {
    const d = buildDemoData('2026-06-10')
    const kinds = new Set(allAlerts(d.workouts, d.exercises, '2026-06-10').map((a) => a.kind))
    expect([...kinds].sort()).toEqual(['decline', 'fatigue', 'ready', 'stall'])
  })
})

it('última vez: ignora el propio entreno y los posteriores', () => {
  const ws = [workout('2026-01-01', [set(80, 8, 1)]), workout('2026-01-08', [set(82, 8, 1)]), workout('2026-01-15', [set(90, 8, 1)])]
  expect(lastPerformance(ws, 'a', { id: '2026-01-08', date: '2026-01-08' })?.date).toBe('2026-01-01')
  expect(lastPerformance(ws, 'zzz', { id: 'x', date: '2026-02-01' })).toBeNull()
})
