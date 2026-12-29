import type { Routine, Workout } from './types'

/** Discos para elegir. Los cinco primeros son los oficiales de halterofilia: 25, 20, 15, 10 y 5 kg. */
export const PLATES = [
  { name: 'Rojo', color: '#d8343c' },
  { name: 'Azul', color: '#2f6fde' },
  { name: 'Amarillo', color: '#f5c531' },
  { name: 'Verde', color: '#2e9e5b' },
  { name: 'Blanco', color: '#eef2f3' },
  { name: 'Naranja', color: '#f0802e' },
  { name: 'Morado', color: '#9a5fe0' },
  { name: 'Turquesa', color: '#35b8c4' },
  { name: 'Rosa', color: '#ec6fae' },
  { name: 'Lima', color: '#a8d84e' },
] as const

export const plateAt = (i: number): string => PLATES[i % PLATES.length]!.color

/** Color de cada rutina. Las que no tienen uno guardado lo toman de su orden. */
export function routineColors(routines: Routine[]): Map<string, string> {
  const active = routines.filter((r) => !r.archived).sort((a, b) => a.position - b.position)
  const colors = new Map(active.map((r, i) => [r.id, r.color ?? plateAt(i)]))
  for (const r of routines) if (r.archived && r.color) colors.set(r.id, r.color)
  return colors
}

/** Color de un entreno: el de su rutina, o gris si fue libre. */
export const workoutColor = (colors: Map<string, string>, w: Pick<Workout, 'routine_id'>): string =>
  (w.routine_id && colors.get(w.routine_id)) || 'var(--color-steel)'

/** Para una rutina nueva: el primer disco que no use ninguna otra. */
export function freeColor(routines: Routine[]): string {
  const active = routines.filter((r) => !r.archived)
  const used = new Set(routineColors(active).values())
  return PLATES.find((p) => !used.has(p.color))?.color ?? plateAt(active.length)
}
