import { expect, it } from 'vitest'
import { freeColor, plateAt, routineColors } from '../src/lib/colors'
import type { Routine } from '../src/lib/types'

const r = (id: string, position: number, color: string | null = null, archived = false): Routine =>
  ({ id, name: id, position, color, archived, exercise_ids: [] })

it('usa el color elegido y, si no hay, el del orden', () => {
  const c = routineColors([r('b', 1, '#ec6fae'), r('a', 0), r('vieja', 2, '#2e9e5b', true)])
  expect([c.get('a'), c.get('b'), c.get('vieja')]).toEqual([plateAt(0), '#ec6fae', '#2e9e5b'])
})
it('propone un color libre a la rutina nueva', () => {
  expect(freeColor([0, 1, 2, 3, 4].map((i) => r(String(i), i, plateAt(i))))).toBe(plateAt(5))
  expect(freeColor([r('a', 0, plateAt(1))])).toBe(plateAt(0))
})
