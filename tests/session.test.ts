import { describe, expect, it } from 'vitest'
import { buildDemoData } from '../src/data/demoData'
import { completeSet, draftExercise, draftFromWorkout, draftToWorkout, moveItem, newDraft, nextDrop, suggestedDuration, validSet } from '../src/lib/draft'
import { toCSV, toJSON } from '../src/lib/export'
import { parseNum, setLabel } from '../src/lib/format'
import { type KV, Outbox, overlay } from '../src/lib/outbox'
import { today } from '../src/lib/dates'
import type { Workout } from '../src/lib/types'

const data = buildDemoData(today())

function memory(): KV {
  const m = new Map<string, string>()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) }
}

describe('borrador', () => {
  it('acepta coma y punto decimal', () => {
    expect([parseNum('82,5'), parseNum('82.5'), parseNum('82,'), parseNum(''), parseNum('8x')]).toEqual([82.5, 82.5, 82, null, null])
  })
  it('precarga la última vez y solo guarda las series hechas', () => {
    const d = newDraft(data, data.routines[0]!)
    expect(d.exercises.map((e) => e.exercise_id)).toEqual(data.routines[0]!.exercise_ids)
    expect(d.exercises[0]!.sets[0]!.weight).not.toBe('')
    d.exercises[1]!.sets[1]!.done = true
    const w = draftToWorkout(d)
    expect(w.sets).toHaveLength(1)
    expect(w.sets[0]).toMatchObject({ exercise_order: 2, set_number: 1 })
  })
  it('al reordenar ejercicios se guarda el orden nuevo', () => {
    expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b'])
    expect(moveItem(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c'])
    const d = newDraft(data, data.routines[0]!)
    const moved = d.exercises.at(-1)!
    moved.sets[0]!.done = true
    const w = draftToWorkout({ ...d, exercises: moveItem(d.exercises, d.exercises.length - 1, 0) })
    expect(w.sets[0]).toMatchObject({ exercise_id: moved.exercise_id, exercise_order: 1 })
  })
  it('rechaza lo que rechazaría la base de datos', () => {
    const s = { id: '1', type: 'working' as const, rir: null, done: true }
    expect(validSet({ ...s, weight: '80', reps: '0' })).toBeNull()
    expect(validSet({ ...s, weight: '80', reps: '7,5' })).toBeNull()
    expect(validSet({ ...s, weight: '0', reps: '8' })).toEqual({ weight_kg: 0, reps: 8, rir: null, drops: null })
  })
  it('un drop set se guarda sin RIR, se precarga la próxima vez y no admite bajadas a medias', () => {
    const d = newDraft(data, null)
    const id = data.exercises[0]!.id
    const set = { id: '1', type: 'working' as const, weight: '80', reps: '8', rir: 2, done: true, drops: [{ weight: '62,5', reps: '6' }] }
    const w = draftToWorkout({ ...d, exercises: [{ exercise_id: id, sets: [set] }] })
    expect(w.sets[0]).toMatchObject({ weight_kg: 80, reps: 8, rir: null, drops: [{ weight_kg: 62.5, reps: 6 }] })
    expect(setLabel(w.sets[0]!).replaceAll('\u00a0', ' ')).toBe('80 × 8 → 62,5 × 6')
    expect(draftExercise({ ...data, workouts: [w] }, id, { id: 'otro', date: w.date }).sets[0]).toMatchObject({ drops: set.drops, done: false })
    expect(validSet({ ...set, drops: [...set.drops, { weight: '', reps: '6' }] })).toBeNull()
  })
  it('propone un 20 % menos para la siguiente bajada', () => {
    expect(['80', '82,5', '10', '1', '0', ''].map((weight) => nextDrop({ weight, reps: '8' }).weight)).toEqual(['62,5', '65', '8', '0,5', '0', ''])
  })
  it('editar y volver a guardar sin cambios no altera el entreno', () => {
    for (const w of data.workouts) expect(draftToWorkout(draftFromWorkout(w))).toEqual(w)
  })
})

describe('cola sin conexión', () => {
  const w = data.workouts[0]!
  it('conserva lo que falla y lo envía después', async () => {
    let online = false
    const sent: string[] = []
    const box = new Outbox<Workout>(memory(), 'k', async (x) => { if (!online) throw new Error('sin red'); sent.push(x.id) })
    box.add(w); box.add(w)
    expect(await box.flush()).toBe('sin red')
    expect(box.list()).toHaveLength(1)
    online = true
    await Promise.all([box.flush(), box.flush()])
    expect(sent).toEqual([w.id])
    expect(box.list()).toEqual([])
  })
  it('no pierde una edición hecha durante el envío', async () => {
    const edited: Workout = { ...w, general_notes: 'editado' }
    const box: Outbox<Workout> = new Outbox(memory(), 'k', async (x) => { if (x.general_notes !== 'editado') box.add(edited) })
    box.add(w)
    await box.flush()
    expect(box.list()).toEqual([edited])
    expect(overlay([w], box.list())).toEqual([edited])
  })
})

describe('exportación', () => {
  it('CSV: una fila por serie, escapado y con entrenos de solo cardio', () => {
    const cardio: Workout = { ...data.workouts[0]!, id: 'c', sets: [], duration_minutes: null, cardio_minutes: 30, general_notes: 'dijo "hola", y\nsalto' }
    const csv = toCSV({ ...data, workouts: [data.workouts[0]!, cardio] })
    expect(csv).toContain('"dijo ""hola"", y\nsalto"')
    const lines = csv.replace('y\nsalto', 'y salto').trimEnd().split('\n')
    expect(lines).toHaveLength(1 + data.workouts[0]!.sets.length + 1)
    expect(lines.find((l) => l.includes(',Press plano en smith,'))!.split(',')).toHaveLength(18)
    expect(lines.find((l) => l.startsWith('c,'))).toMatch(/Tríceps,{12}30,/)
  })
  it('JSON completo', () => expect(JSON.parse(toJSON(data)).workouts).toHaveLength(data.workouts.length))
})

describe('completeSet', () => {
  const s = (weight: string, reps = '8') => ({ id: weight + Math.random(), type: 'working' as const, weight, reps, rir: null, done: false })
  const ref = (w: number, n: number) => ({ id: String(n), exercise_id: 'a', exercise_order: 1, set_number: n, set_type: 'working' as const, weight_kg: w, reps: 8, rir: null })
  it('propaga el peso nuevo a las series que iban igual, pero respeta una pirámide', () => {
    const ex = { exercise_id: 'a', sets: [s('82,5'), s('80'), s('70'), s('', '')] }
    const out = completeSet(ex, 0, [ref(80, 1), ref(80, 2), ref(70, 3)])
    expect(out.sets.map((x) => [x.weight, x.reps, x.done])).toEqual([['82,5', '8', true], ['82,5', '8', false], ['70', '8', false], ['82,5', '8', false]])
  })
})

describe('duración', () => {
  const min = 60_000
  const d = { ...newDraft(data, null), created_at: new Date(2026, 0, 5, 18, 0).toISOString(), date: '2026-01-05' }
  const t0 = Date.parse(d.created_at)
  it('cuenta desde que se abre la sesión', () => expect(suggestedDuration(d, t0 + 62 * min)).toBe('62'))
  it('incluye el cardio de después de las pesas', () => expect(suggestedDuration({ ...d, last_set_at: t0 + 50 * min }, t0 + 90 * min)).toBe('90'))
  it('si se olvidó terminar, corta en la última serie', () => expect(suggestedDuration({ ...d, last_set_at: t0 + 50 * min }, t0 + 600 * min)).toBe('50'))
  it('no inventa duración para otro día', () => expect(suggestedDuration({ ...d, date: '2026-01-02' }, t0 + 5 * min)).toBe(''))
  it('se guarda', () => expect(draftToWorkout({ ...d, duration_minutes: '62' }).duration_minutes).toBe(62))
})
