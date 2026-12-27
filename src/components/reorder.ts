import { type KeyboardEvent, type PointerEvent, type RefObject, useLayoutEffect, useRef, useState } from 'react'

/** Alto en px de cada bloque plegado mientras se arrastra. Fijo, para no tener que medir nada. */
export const ROW = 56
const THRESHOLD = 4
const EDGE = 56

interface Gesture { el: HTMLElement; from: number; y0: number; y: number; scroll0: number; active: boolean }
interface Drag { from: number; to: number; dy: number }

/**
 * Reordenar arrastrando desde un asa. Mientras dura el gesto la lista se pliega a filas de ROW px
 * y todo se mueve con transform: el DOM no se reordena hasta soltar, porque mover el elemento
 * que tiene capturado el puntero cortaría el gesto.
 */
export function useReorder(count: number, scroller: RefObject<HTMLElement | null>, onMove: (from: number, to: number) => void) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const gesture = useRef<Gesture | null>(null)
  const dragging = drag !== null

  const measure = (g: Gesture): Drag => {
    const dy = g.y - g.y0 + (scroller.current?.scrollTop ?? 0) - g.scroll0
    return { from: g.from, to: Math.min(count - 1, Math.max(0, Math.round(g.from + dy / ROW))), dy }
  }

  // Al plegar y al desplegar cambia el alto de todo: se recoloca el scroll para que el bloque siga bajo el dedo.
  useLayoutEffect(() => {
    const g = gesture.current
    const box = scroller.current
    if (!g || !box) return
    box.scrollTop += g.el.getBoundingClientRect().top + ROW / 2 - g.y
    if (!dragging) {
      gesture.current = null
      return
    }
    g.y0 = g.y
    g.scroll0 = box.scrollTop
    let frame = requestAnimationFrame(function step() {
      const { top, bottom } = box.getBoundingClientRect()
      const { to } = measure(g)
      if (g.y < top + EDGE && to > 0) box.scrollTop -= 6
      else if (g.y > bottom - EDGE && to < count - 1) box.scrollTop += 6
      const next = measure(g)
      setDrag((d) => (d && (d.dy !== next.dy || d.to !== next.to) ? next : d))
      frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [dragging])

  const end = (commit: boolean) => {
    const g = gesture.current
    if (!g) return
    if (!g.active) {
      gesture.current = null
      return
    }
    g.active = false
    const { from, to } = measure(g)
    setDrag(null)
    if (commit && from !== to) onMove(from, to)
  }

  const handleProps = (i: number) => ({
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      const el = e.currentTarget.closest<HTMLElement>('[data-reorder]')
      if (gesture.current || e.button !== 0 || !el) return
      e.currentTarget.setPointerCapture(e.pointerId)
      gesture.current = { el, from: i, y0: e.clientY, y: e.clientY, scroll0: 0, active: false }
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const g = gesture.current
      if (!g || !e.currentTarget.hasPointerCapture(e.pointerId)) return
      g.y = e.clientY
      if (!g.active && Math.abs(g.y - g.y0) > THRESHOLD) {
        g.active = true
        setDrag({ from: i, to: i, dy: 0 })
      }
    },
    onPointerUp: () => end(true),
    onPointerCancel: () => end(false),
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      const to = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : -1
      if (gesture.current || to < 0 || to >= count) return
      e.preventDefault()
      onMove(i, to)
    },
  })

  const offset = (i: number): number => {
    if (!drag) return 0
    const { from, to, dy } = drag
    if (i === from) return dy
    if (i > from && i <= to) return -ROW
    if (i < from && i >= to) return ROW
    return 0
  }

  return { dragging, draggedIndex: drag?.from ?? null, handleProps, offset }
}
