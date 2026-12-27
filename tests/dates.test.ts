import { describe, expect, it } from 'vitest'
import { addMonths, monthGrid } from '../src/lib/dates'

describe('calendario', () => {
  it('coloca el día 1 en su columna, con la semana empezando en lunes', () => {
    expect(monthGrid('2026-12').slice(0, 2)).toEqual([null, '2026-12-01']) // martes
    expect(monthGrid('2026-06')[0]).toBe('2026-06-01') // lunes
    expect(monthGrid('2026-11').findIndex(Boolean)).toBe(6) // domingo
  })
  it('acierta el último día, también en bisiestos', () => {
    expect(['2026-12', '2027-02', '2028-02'].map((m) => monthGrid(m).at(-1))).toEqual(['2026-12-31', '2027-02-28', '2028-02-29'])
  })
  it('cambia de año al pasar de mes', () => {
    expect([addMonths('2026-12', 1), addMonths('2026-01', -1)]).toEqual(['2027-01', '2025-12'])
  })
})
